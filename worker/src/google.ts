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

const G = 'https://www.googleapis.com/auth/';
// Which scopes each app service needs. One Google sign-in asks for all of them; the user may
// untick some, and a service counts as connected only when all of its scopes were granted.
export const SERVICE_SCOPES = {
  gmail: [`${G}gmail.readonly`, `${G}gmail.send`],
  calendar: [`${G}calendar.events`],
  drive: [`${G}drive.readonly`],
  // Create new files (an edited copy of a doc). drive.file only reaches files this app made.
  driveWrite: [`${G}drive.file`],
  contacts: [`${G}contacts.readonly`, `${G}contacts.other.readonly`],
} as const;
export type GoogleService = keyof typeof SERVICE_SCOPES;
export const GOOGLE_SERVICES = Object.keys(SERVICE_SCOPES) as GoogleService[];
export const GOOGLE_SCOPES = ['openid', 'email', ...Object.values(SERVICE_SCOPES).flat()];

// Connections made before a service existed stored no scope list: they had Gmail and Calendar.
const LEGACY_SCOPES = [...SERVICE_SCOPES.gmail, ...SERVICE_SCOPES.calendar];

export const grantedServices = (scopes: string[]) =>
  GOOGLE_SERVICES.filter((s) => SERVICE_SCOPES[s].every((x) => scopes.includes(x)));

const TIMEOUT_MS = 15_000;
type Stored = { refresh: string; email: string; scopes?: string[] };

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
  if (grantedServices(granted).length === 0) throw new Error('scopes_missing');
  // The id_token comes straight from Google's token endpoint over TLS, so its claims can be read as is.
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(t.id_token.split('.')[1] ?? ''))) as { email?: string };
  const stored: Stored = { refresh: t.refresh_token, email: claims.email ?? '', scopes: granted };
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
  return stored
    ? { connected: true, email: stored.email, services: grantedServices(stored.scopes ?? LEGACY_SCOPES) }
    : { connected: false, email: null, services: [] as GoogleService[] };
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

  async function raw(url: string, init: RequestInit = {}) {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`google ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
    return res;
  }
  const call = async <T>(url: string, init: RequestInit = {}) => (await (await raw(url, init)).json()) as T;
  const text = async (url: string) => (await raw(url)).text();

  return { email: stored.email, services: grantedServices(stored.scopes ?? LEGACY_SCOPES), call, text };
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

// ---- Drive ----

type DriveFile = { id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string; owners?: { displayName?: string }[] };
const FILE_FIELDS = 'id,name,mimeType,modifiedTime,webViewLink,owners(displayName)';

export async function driveSearch(g: GoogleClient, query: string) {
  const term = query.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const q = `trashed = false and (name contains '${term}' or fullText contains '${term}')`;
  const params = new URLSearchParams({ q, pageSize: '10', fields: `files(${FILE_FIELDS})`, orderBy: 'modifiedTime desc' });
  // fullText search can't be ordered; retry unordered if Google refuses.
  const data = await g
    .call<{ files?: DriveFile[] }>(`https://www.googleapis.com/drive/v3/files?${params}`)
    .catch(() => {
      params.delete('orderBy');
      return g.call<{ files?: DriveFile[] }>(`https://www.googleapis.com/drive/v3/files?${params}`);
    });
  return (data.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    type: f.mimeType.replace('application/vnd.google-apps.', 'google '),
    modified: f.modifiedTime ?? '',
    owner: f.owners?.[0]?.displayName ?? '',
    link: f.webViewLink ?? '',
  }));
}

// Google Docs, Sheets and Slides are exported as text; plain text files are read as they are.
const EXPORTS: Record<string, string> = {
  'application/vnd.google-apps.document': 'text/plain',
  'application/vnd.google-apps.spreadsheet': 'text/csv',
  'application/vnd.google-apps.presentation': 'text/plain',
};

export async function driveRead(g: GoogleClient, id: string) {
  const fileId = encodeURIComponent(id);
  const f = await g.call<DriveFile>(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=${FILE_FIELDS}`);
  let content: string;
  if (EXPORTS[f.mimeType]) {
    content = await g.text(`https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=${encodeURIComponent(EXPORTS[f.mimeType])}`);
  } else if (/^text\/|json|xml|csv/.test(f.mimeType)) {
    content = await g.text(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
  } else {
    return { name: f.name, type: f.mimeType, link: f.webViewLink ?? '', content: 'This file type can’t be read as text. Share the link instead.' };
  }
  return { name: f.name, type: f.mimeType, link: f.webViewLink ?? '', content: content.trim().slice(0, 6000) };
}

// ---- Contacts ----

type Person = { names?: { displayName?: string }[]; emailAddresses?: { value?: string }[]; phoneNumbers?: { value?: string }[] };

// Saved contacts plus "other contacts" (people the user has emailed). Use it to find an address
// instead of guessing one.
export async function contactsSearch(g: GoogleClient, query: string) {
  const q = encodeURIComponent(query);
  const [saved, other] = await Promise.all([
    g.call<{ results?: { person: Person }[] }>(
      `https://people.googleapis.com/v1/people:searchContacts?query=${q}&readMask=names,emailAddresses,phoneNumbers&pageSize=10`,
    ),
    g
      .call<{ results?: { person: Person }[] }>(
        `https://people.googleapis.com/v1/otherContacts:search?query=${q}&readMask=names,emailAddresses&pageSize=10`,
      )
      .catch(() => ({ results: [] })),
  ]);
  const seen = new Set<string>();
  return [...(saved.results ?? []), ...(other.results ?? [])]
    .map(({ person: p }) => ({
      name: p.names?.[0]?.displayName ?? '',
      emails: (p.emailAddresses ?? []).map((e) => e.value ?? '').filter(Boolean),
      phones: (p.phoneNumbers ?? []).map((e) => e.value ?? '').filter(Boolean),
    }))
    .filter((p) => {
      const key = p.emails[0] ?? p.name;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 10);
}

// The People API's search reads a cache that needs one empty query to warm up.
export const warmContacts = (g: GoogleClient) =>
  Promise.all([
    g.call(`https://people.googleapis.com/v1/people:searchContacts?query=&readMask=names`).catch(() => {}),
    g.call(`https://people.googleapis.com/v1/otherContacts:search?query=&readMask=names`).catch(() => {}),
  ]);

// A new Google Doc from plain text: uploaded as text and converted by Drive.
export async function driveCreateDoc(g: GoogleClient, doc: { title: string; content: string }) {
  const boundary = `duroma${crypto.randomUUID().replace(/-/g, '')}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify({ name: doc.title, mimeType: 'application/vnd.google-apps.document' }),
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    doc.content,
    `--${boundary}--`,
  ].join('\r\n');
  const file = await g.call<{ id: string; webViewLink?: string }>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body },
  );
  return { id: file.id, link: file.webViewLink ?? '' };
}
