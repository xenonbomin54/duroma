// Google account access for the mail and schedule agents: OAuth, token storage and the
// Gmail / Calendar calls the model's tools use. Tokens live in KV (GOOGLE_TOKENS), encrypted
// with TOKEN_KEY, keyed by Supabase user id. The app never sees them.

import { decrypt, encrypt, fromB64url } from './crypto';

declare global {
  namespace Cloudflare {
    interface Env {
      GOOGLE_CLIENT_ID?: string;
      GOOGLE_CLIENT_SECRET?: string;
      TOKEN_KEY?: string;
    }
  }
}

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
];

const TIMEOUT_MS = 15_000;
type Stored = { refresh: string; email: string };

export const googleConfigured = (env: Cloudflare.Env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.TOKEN_KEY);
const tokenKey = (userId: string) => `google:${userId}`;

export function authUrl(env: Cloudflare.Env, redirectUri: string, state: string) {
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    // A refresh token, so the agent can act later without the user present.
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

type TokenResponse = { access_token?: string; refresh_token?: string; id_token?: string; scope?: string; error?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return (await res.json().catch(() => ({ error: 'bad_response' }))) as TokenResponse;
}

// Finishes the OAuth flow and stores the refresh token. Returns the Google account's email.
export async function connect(env: Cloudflare.Env, userId: string, code: string, redirectUri: string): Promise<string> {
  const t = await tokenRequest({
    code,
    client_id: env.GOOGLE_CLIENT_ID!,
    client_secret: env.GOOGLE_CLIENT_SECRET!,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  if (!t.refresh_token || !t.id_token) throw new Error(`google token exchange failed: ${t.error ?? 'no refresh token'}`);
  const granted = (t.scope ?? '').split(' ');
  const missing = GOOGLE_SCOPES.filter((s) => s.startsWith('https://') && !granted.includes(s));
  if (missing.length > 0) throw new Error('scopes_missing');
  // The id_token comes straight from Google's token endpoint over TLS, so its claims can be read as is.
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(t.id_token.split('.')[1] ?? ''))) as { email?: string };
  const stored: Stored = { refresh: t.refresh_token, email: claims.email ?? '' };
  await env.GOOGLE_TOKENS.put(tokenKey(userId), await encrypt(env.TOKEN_KEY!, JSON.stringify(stored)));
  return stored.email;
}

async function load(env: Cloudflare.Env, userId: string): Promise<Stored | null> {
  if (!googleConfigured(env)) return null;
  const sealed = await env.GOOGLE_TOKENS.get(tokenKey(userId));
  if (!sealed) return null;
  try {
    return JSON.parse(await decrypt(env.TOKEN_KEY!, sealed)) as Stored;
  } catch (e) {
    console.error('google token unreadable', e);
    return null;
  }
}

export async function status(env: Cloudflare.Env, userId: string) {
  const stored = await load(env, userId);
  return stored ? { connected: true, email: stored.email } : { connected: false, email: null };
}

export async function disconnect(env: Cloudflare.Env, userId: string) {
  const stored = await load(env, userId);
  await env.GOOGLE_TOKENS.delete(tokenKey(userId));
  if (stored) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(stored.refresh)}`, { method: 'POST' }).catch(() => {});
  }
}

// A Google API client for one request. Returns null when the account isn't connected or access
// was revoked (then the stored token is dropped, so the app shows it as disconnected).
export async function client(env: Cloudflare.Env, userId: string) {
  const stored = await load(env, userId);
  if (!stored) return null;
  const t = await tokenRequest({
    refresh_token: stored.refresh,
    client_id: env.GOOGLE_CLIENT_ID!,
    client_secret: env.GOOGLE_CLIENT_SECRET!,
    grant_type: 'refresh_token',
  });
  if (!t.access_token) {
    console.error('google refresh failed', t.error);
    if (t.error === 'invalid_grant') await env.GOOGLE_TOKENS.delete(tokenKey(userId));
    return null;
  }
  const token = t.access_token;

  async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`google ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
    return (await res.json()) as T;
  }

  return { email: stored.email, call };
}

export type GoogleClient = NonNullable<Awaited<ReturnType<typeof client>>>;

// ---- Gmail ----

type GmailHeader = { name: string; value: string };
type GmailPart = { mimeType?: string; body?: { data?: string }; parts?: GmailPart[]; headers?: GmailHeader[] };
type GmailMessage = { id: string; threadId: string; snippet?: string; payload?: GmailPart; labelIds?: string[] };

const header = (p: GmailPart | undefined, name: string) =>
  p?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

const decodeBody = (data: string) => new TextDecoder().decode(fromB64url(data));

function bodyText(part: GmailPart | undefined): string {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) return decodeBody(part.body.data);
  for (const p of part.parts ?? []) {
    const text = bodyText(p);
    if (text) return text;
  }
  if (part.mimeType === 'text/html' && part.body?.data) {
    return decodeBody(part.body.data)
      .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '')
      .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/\n{3,}/g, '\n\n');
  }
  return '';
}

export async function gmailSearch(g: GoogleClient, query: string, max: number) {
  const list = await g.call<{ messages?: { id: string }[] }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q: query, maxResults: String(max) })}`,
  );
  const ids = (list.messages ?? []).map((m) => m.id);
  const meta = await Promise.all(
    ids.map((id) =>
      g.call<GmailMessage>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
      ),
    ),
  );
  return meta.map((m) => ({
    id: m.id,
    from: header(m.payload, 'From'),
    subject: header(m.payload, 'Subject'),
    date: header(m.payload, 'Date'),
    unread: m.labelIds?.includes('UNREAD') ?? false,
    snippet: m.snippet ?? '',
  }));
}

export async function gmailRead(g: GoogleClient, id: string) {
  const m = await g.call<GmailMessage>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`);
  return {
    id: m.id,
    from: header(m.payload, 'From'),
    to: header(m.payload, 'To'),
    subject: header(m.payload, 'Subject'),
    date: header(m.payload, 'Date'),
    body: bodyText(m.payload).trim().slice(0, 4000),
  };
}

// RFC 2822 message with UTF-8 headers and body (Korean text survives every hop).
const mimeWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(s)))}?=`);

export async function gmailSend(g: GoogleClient, mail: { to: string[]; cc: string[]; subject: string; body: string }) {
  const bodyB64 = btoa(String.fromCharCode(...new TextEncoder().encode(mail.body)))
    .match(/.{1,76}/g)!
    .join('\r\n');
  const lines = [
    `From: ${g.email}`,
    `To: ${mail.to.join(', ')}`,
    ...(mail.cc.length ? [`Cc: ${mail.cc.join(', ')}`] : []),
    `Subject: ${mimeWord(mail.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    bodyB64,
  ];
  const raw = btoa(lines.join('\r\n')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sent = await g.call<{ id: string }>('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    body: JSON.stringify({ raw }),
  });
  return { id: sent.id };
}

// ---- Calendar ----

type CalEvent = {
  id: string;
  summary?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { email: string }[];
  htmlLink?: string;
};

export async function calendarList(g: GoogleClient, from: string, to: string) {
  const q = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime', maxResults: '25' });
  const data = await g.call<{ items?: CalEvent[] }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`);
  return (data.items ?? []).map((e) => ({
    title: e.summary ?? '(no title)',
    start: e.start?.dateTime ?? e.start?.date ?? '',
    end: e.end?.dateTime ?? e.end?.date ?? '',
    location: e.location ?? '',
    attendees: (e.attendees ?? []).map((a) => a.email).slice(0, 10),
  }));
}

export async function calendarCreate(
  g: GoogleClient,
  ev: { title: string; start: string; end: string; timeZone: string; attendees: string[]; location: string; description: string },
) {
  const created = await g.call<CalEvent>('https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all', {
    method: 'POST',
    body: JSON.stringify({
      summary: ev.title,
      location: ev.location || undefined,
      description: ev.description || undefined,
      start: { dateTime: ev.start, timeZone: ev.timeZone },
      end: { dateTime: ev.end, timeZone: ev.timeZone },
      attendees: ev.attendees.map((email) => ({ email })),
    }),
  });
  return { id: created.id, link: created.htmlLink ?? '' };
}
