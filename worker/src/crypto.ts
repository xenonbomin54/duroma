// Encryption for stored OAuth tokens and signing for OAuth state, both keyed by the TOKEN_KEY secret
// (32 random bytes, base64). Create it once with:
//   openssl rand -base64 32 | npx wrangler secret put TOKEN_KEY

const enc = new TextEncoder();
const dec = new TextDecoder();

function fromB64(b64: string): Uint8Array {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function toB64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export const b64url = (bytes: Uint8Array) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64url = (s: string) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));

function rawKey(secret: string): Uint8Array {
  const key = fromB64(secret);
  if (key.length !== 32) throw new Error('TOKEN_KEY must be 32 bytes, base64');
  return key;
}

async function aesKey(secret: string) {
  return crypto.subtle.importKey('raw', rawKey(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey('raw', rawKey(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

// AES-GCM with a random 12-byte IV; output is iv + ciphertext, base64.
export async function encrypt(secret: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(plain)));
  const out = new Uint8Array(iv.length + data.length);
  out.set(iv);
  out.set(data, iv.length);
  return toB64(out);
}

export async function decrypt(secret: string, sealed: string): Promise<string> {
  const bytes = fromB64(sealed);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await aesKey(secret), bytes.slice(12));
  return dec.decode(plain);
}

// A signed, expiring value: base64url(json).base64url(hmac). Used as the OAuth `state`,
// so the callback knows which account started the flow without storing anything.
export async function sign(secret: string, value: Record<string, unknown>, ttlSeconds: number): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ ...value, exp: Date.now() + ttlSeconds * 1000 })));
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body)));
  return `${body}.${b64url(mac)}`;
}

export async function verify<T>(secret: string, token: string): Promise<T | null> {
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromB64url(mac), enc.encode(body));
    if (!ok) return null;
    const value = JSON.parse(dec.decode(fromB64url(body))) as T & { exp?: number };
    return typeof value.exp === 'number' && value.exp > Date.now() ? value : null;
  } catch {
    return null;
  }
}
