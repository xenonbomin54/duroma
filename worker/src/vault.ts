// Saved website logins, for the agent's browser. Each row is one account on one site, in the
// Supabase table site_logins (supabase/migrations/20261223000000_site_logins.sql). The password is
// AES-GCM encrypted here with TOKEN_KEY before it is stored, so the database only ever holds
// ciphertext and the key never leaves the Worker. Rows are read and written with the user's own
// Supabase token, so row level security keeps each user to their own logins.
//
// The model never sees a password: the browser types it straight into the page's field.

import { decrypt, encrypt } from './crypto';

export type SavedLogin = { username: string; password: string };

// Second-level names that sit under a country code (example.co.kr, example.com.au): the site is
// one label further in.
const SHARED_SUFFIX = /^(co|or|go|ne|re|pe|ac|com|net|org|gov|edu)\.[a-z]{2}$/;

// The site a page belongs to, so a login saved on login.example.com also works on www.example.com.
export function siteOf(host: string) {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  if (labels.length <= 2 || /^\d+$/.test(labels[labels.length - 1])) return labels.join('.');
  const lastTwo = labels.slice(-2).join('.');
  return SHARED_SUFFIX.test(lastTwo) ? labels.slice(-3).join('.') : lastTwo;
}

// Shown to the model and in the app instead of the whole user name.
export function maskUser(username: string) {
  const [name, domain] = username.split('@');
  const head = name.slice(0, Math.min(2, Math.max(1, name.length - 2)));
  return `${head}${'*'.repeat(Math.max(2, name.length - head.length))}${domain ? `@${domain}` : ''}`;
}

export type Vault = {
  find(site: string): Promise<SavedLogin | null>;
  save(site: string, login: SavedLogin): Promise<boolean>;
};

// The vault of the signed-in user whose `Authorization` header this is; null when saving logins
// isn't possible (demo mode, no TOKEN_KEY).
export function vaultFor(env: Cloudflare.Env, authorization: string | null): Vault | null {
  const base = (env.SUPABASE_URL as string).replace(/\/+$/, '');
  if (!base || !env.TOKEN_KEY || !authorization) return null;
  const headers = { apikey: env.SUPABASE_KEY as string, Authorization: authorization, 'Content-Type': 'application/json' };
  const table = `${base}/rest/v1/site_logins`;
  return {
    async find(site) {
      try {
        const res = await fetch(`${table}?site=eq.${encodeURIComponent(site)}&select=username,secret&order=updated_at.desc&limit=1`, {
          headers,
          signal: AbortSignal.timeout(8_000),
        });
        if (!res.ok) {
          console.error('vault read failed', res.status);
          return null;
        }
        const [row] = (await res.json()) as { username: string; secret: string }[];
        return row ? { username: row.username, password: await decrypt(env.TOKEN_KEY!, row.secret) } : null;
      } catch (e) {
        console.error('vault read failed', e instanceof Error ? e.name : 'error');
        return null;
      }
    },
    async save(site, login) {
      try {
        const res = await fetch(`${table}?on_conflict=user_id,site,username`, {
          method: 'POST',
          headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            site,
            username: login.username,
            secret: await encrypt(env.TOKEN_KEY!, login.password),
            updated_at: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(8_000),
        });
        if (!res.ok) console.error('vault save failed', res.status);
        return res.ok;
      } catch (e) {
        console.error('vault save failed', e instanceof Error ? e.name : 'error');
        return false;
      }
    },
  };
}
