import { fetch as streamingFetch } from 'expo/fetch';
import { accessToken } from '@/lib/auth';
import type { Lang } from '@/lib/i18n';
import { ownBrowser, phoneBrowser } from '@/lib/ownBrowser';
import type { PhoneCommand } from '@/lib/phoneBrowser';
import { launcher } from '@/lib/launch';
import type { Launch } from '../../worker/src/launch';

// Client for the duroma agent Worker (worker/). The Worker holds the NVIDIA API key;
// the app only knows its URL. Without EXPO_PUBLIC_AGENT_URL the app falls back to canned replies.
export const AGENT_URL = process.env.EXPO_PUBLIC_AGENT_URL?.replace(/\/+$/, '') ?? '';

export type AgentErrorCode =
  | 'network'
  | 'timeout'
  | 'rate_limited'
  | 'daily_limit'
  | 'blocked'
  | 'unauthorized'
  | 'images_unavailable'
  | 'failed';

export class AgentError extends Error {
  constructor(public code: AgentErrorCode) {
    super(code);
  }
}

// The Worker accepts at most 30 messages; keep the most recent ones that fit.
const MAX_MESSAGES = 30;
const MAX_TOTAL = 20000;
const MAX_TEXT = 4000;
// Pictures sent along: from the most recent messages that have some, newest first.
const MAX_IMAGES = 4;
const IMAGE_TURNS = 2;
// Up to three web searches plus four model calls; allow more than a plain model call.
// The Worker may make several model calls (up to 50 s each) for one answer.
const TIMEOUT_MS = 150_000;

// `images`: pictures attached to a user message (data: URLs or signed links).
export type AgentTurn = { role: 'user' | 'agent'; text: string; images?: string[] };
export type AgentService = { id: string; name: string; connected: boolean };
export type AgentSource = { title: string; url: string };
// `service`: an app service id, or app:<toolkit> for one of the other apps (with its name and logo).
export type ConnectRequest = { service: string; reason: string; name?: string; logo?: string | null };
// Today's use of a daily allowance; `limit` null means no limit.
export type Quota = { used: number; limit: number | null };
// plan: the account's plan; browser: today's website tasks; connections: how many apps it may connect (null: no limit).
export type Usage = { searches: Quota; messages?: Quota; browser?: Quota; plan?: 'free' | 'plus' | 'pro'; connections?: number | null };

// Something the agent prepared that only happens after the user approves it in the app.
export type SendEmail = { id: string; kind: 'send_email'; to: string[]; cc: string[]; subject: string; body: string };
export type CreateEvent = {
  id: string;
  kind: 'create_event';
  title: string;
  start: string;
  end: string;
  timeZone: string;
  attendees: string[];
  location: string;
  description: string;
};
export type CreateDoc = { id: string; kind: 'create_doc'; title: string; content: string };
// A tool in another app that changes something (posting, creating, deleting …).
export type AppAction = {
  id: string;
  kind: 'app_action';
  tool: string;
  toolkit: string;
  toolkitName: string;
  logo: string | null;
  title: string;
  arguments: Record<string, unknown>;
};
// An app to open (Launch) needs no approval: it comes as done.
// `link`: where the result can be opened (a new Doc), once done.
export type PendingAction = (SendEmail | CreateEvent | CreateDoc | AppAction | Launch) & {
  status?: 'pending' | 'done' | 'cancelled' | 'failed';
  link?: string;
};

export type AgentReply = {
  text: string;
  sources: AgentSource[];
  connect: ConnectRequest[];
  actions: PendingAction[];
  usage?: Usage;
};
// `services`: app service ids the granted Google permissions cover (gmail, calendar, drive, contacts).
export type GoogleStatus = { available: boolean; connected: boolean; email: string | null; services?: string[] };
// Naver Mail through IMAP: `email` is the connected address.
// imap / login: which ways in the agent server offers; mode: how it is connected now.
export type NaverStatus = { available: boolean; connected: boolean; email: string | null; imap?: boolean; login?: boolean; mode?: 'imap' | 'login' | null };

async function authHeaders(): Promise<Record<string, string>> {
  const token = await accessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// The free plan's connections are all in use; the user has to disconnect one first.
// The app has no sign-in duroma can use (Composio doesn't hold one for it, e.g. Spotify).
export class UnsupportedAppError extends Error {
  constructor() {
    super('not_supported');
  }
}

export class ConnectionLimitError extends Error {
  constructor(public limit: number) {
    super('connection_limit');
  }
}

async function post<T>(path: string, body: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const res = await fetch(`${AGENT_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as T & { error?: string } };
}

// `connectionLimit`: how many connections the account may have (null: no limit).
export async function fetchConnections(): Promise<{ google: GoogleStatus; naver: NaverStatus | null; connectionLimit: number | null } | null> {
  if (!AGENT_URL) return null;
  try {
    const res = await fetch(`${AGENT_URL}/connections`, { headers: await authHeaders() });
    if (!res.ok) return null;
    const data = (await res.json()) as { google?: GoogleStatus; naver?: NaverStatus; connectionLimit?: number | null };
    if (!data.google) return null;
    return { google: data.google, naver: data.naver ?? null, connectionLimit: typeof data.connectionLimit === 'number' ? data.connectionLimit : null };
  } catch {
    return null;
  }
}

// The Google consent page to open; it returns to `returnTo` with ?google=connected|cancelled|error.
export async function googleConnectUrl(returnTo: string): Promise<string> {
  const { ok, data } = await post<{ url?: string; limit?: number }>('/oauth/google/start', { returnTo });
  if (data.error === 'connection_limit') throw new ConnectionLimitError(data.limit ?? 0);
  if (data.error === 'not_supported') throw new UnsupportedAppError();
  if (!ok || !data.url) throw new AgentError('failed');
  return data.url;
}

export async function disconnectGoogle(): Promise<void> {
  const { ok } = await post('/connections/google/disconnect', {});
  if (!ok) throw new AgentError('failed');
}

// Carries out an action the user approved.
// `summary` (what an app returned) and `detail` (why it failed) are passed on to the agent.
export async function runApproved(
  action: PendingAction,
): Promise<{ ok: true; link?: string; summary?: string } | { ok: false; detail?: string }> {
  const { ok, data } = await post<{ result?: { link?: string; summary?: string }; detail?: string }>('/actions/run', { action });
  if (!ok) return { ok: false, detail: data.error === 'rate_limited' ? 'rate limited' : data.detail };
  return { ok: true, link: data.result?.link || undefined, summary: data.result?.summary };
}

// ---- Other apps (Composio, through the Worker) ----

export type AppToolkit = { slug: string; name: string; logo: string | null; description: string };

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${AGENT_URL}${path}`, { headers: await authHeaders() });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

// Apps the user can connect, most used first; `q` searches by name.
export async function fetchAppCatalog(q: string, cursor?: string | null) {
  if (!AGENT_URL) return null;
  const params = new URLSearchParams({ q, ...(cursor ? { cursor } : {}) });
  return getJson<{ available: boolean; items?: AppToolkit[]; next?: string | null }>(`/apps/catalog?${params}`);
}

export async function fetchAppConnections() {
  if (!AGENT_URL) return null;
  return getJson<{ available: boolean; connected?: AppToolkit[] }>('/apps/connections');
}

// The app's connect page; it returns to `returnTo` with ?app=<toolkit>&result=connected|cancelled|error.
export async function appConnectUrl(toolkit: string, returnTo: string): Promise<string> {
  const { ok, data } = await post<{ url?: string; limit?: number }>('/apps/connect', { toolkit, returnTo });
  if (data.error === 'connection_limit') throw new ConnectionLimitError(data.limit ?? 0);
  if (!ok || !data.url) throw new AgentError('failed');
  return data.url;
}

export async function disconnectApp(toolkit: string): Promise<void> {
  const { ok } = await post('/apps/disconnect', { toolkit });
  if (!ok) throw new AgentError('failed');
}

function parseQuota(v: unknown): Quota | undefined {
  const q = v as { used?: unknown; limit?: unknown } | undefined;
  if (!q || typeof q.used !== 'number') return undefined;
  if (typeof q.limit === 'number' || q.limit === null) return { used: q.used, limit: q.limit };
  return undefined;
}

function parseUsage(v: unknown): Usage | undefined {
  const u = v as { searches?: unknown; messages?: unknown; browser?: unknown; plan?: unknown; connections?: unknown } | undefined;
  const searches = parseQuota(u?.searches);
  if (!searches) return undefined;
  const connections = typeof u?.connections === 'number' || u?.connections === null ? u.connections : undefined;
  return { searches, messages: parseQuota(u?.messages), browser: parseQuota(u?.browser), plan: u?.plan === 'pro' || u?.plan === 'plus' ? u.plan : 'free', connections };
}

// Today's web searches for the signed-in user (or this device's IP in demo mode).
export async function fetchUsage(): Promise<Usage | undefined> {
  if (!AGENT_URL) return undefined;
  const token = await accessToken();
  try {
    const res = await fetch(`${AGENT_URL}/usage`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    return res.ok ? parseUsage(await res.json()) : undefined;
  } catch {
    return undefined;
  }
}

function trim(history: AgentTurn[]) {
  const kept: AgentTurn[] = [];
  let total = 0;
  for (let i = history.length - 1; i >= 0 && kept.length < MAX_MESSAGES; i--) {
    // The Worker refuses a message over MAX_TEXT; a long answer or app result is cut instead.
    const turn = history[i].text.length > MAX_TEXT ? { ...history[i], text: `${history[i].text.slice(0, MAX_TEXT - 1)}…` } : history[i];
    total += turn.text.length;
    if (total > MAX_TOTAL) break;
    kept.unshift(turn);
  }
  // The model API expects the conversation to open with the user.
  while (kept.length > 0 && kept[0].role !== 'user') kept.shift();
  // Only the latest pictures go along; older ones become a mention, so follow-ups stay cheap.
  let images = 0;
  let turns = 0;
  for (let i = kept.length - 1; i >= 0; i--) {
    const pics = kept[i].images ?? [];
    if (pics.length === 0) continue;
    const room = turns < IMAGE_TURNS ? Math.max(0, MAX_IMAGES - images) : 0;
    const sent = pics.slice(0, room);
    turns++;
    images += sent.length;
    const dropped = pics.length - sent.length;
    const text = dropped > 0 ? [kept[i].text, `[${dropped} image${dropped > 1 ? 's' : ''} attached earlier]`].filter(Boolean).join('\n') : kept[i].text;
    kept[i] = sent.length > 0 ? { ...kept[i], text, images: sent } : { role: kept[i].role, text };
  }
  return kept;
}

// While an answer is being made: the text written so far, or the tool the agent is using.
// What the agent asks mid-run: login, code or card details in a secure card (the values go
// straight to the Worker's browser, never into the chat), or approval before a purchase.
export type SecretKind = 'username' | 'password' | 'code' | 'card_number' | 'card_expiry' | 'card_cvc' | 'card_name';
export type AgentAsk = { id: string; seconds: number } & (
  | { kind: 'secret'; site: string; fields: SecretKind[]; canSave: boolean }
  | { kind: 'confirm'; site: string; summary: string }
  // The user does a step themselves in a live view of the agent's browser (`url`), then presses Done there.
  | { kind: 'handoff'; site: string; url: string; reason: string }
);
export type AgentProgress = { text: string; tool?: string; query?: string; ask?: AgentAsk };

function toReply(data: Partial<Omit<AgentReply, 'usage'>> & { usage?: unknown }): AgentReply | null {
  if (!data.text) return null;
  return {
    text: data.text,
    sources: Array.isArray(data.sources) ? data.sources.filter((s) => /^https?:\/\//.test(s?.url ?? '')) : [],
    connect: Array.isArray(data.connect) ? data.connect : [],
    actions: Array.isArray(data.actions) ? data.actions.map((a) => ({ ...a, status: a.kind === 'open_app' ? ('done' as const) : ('pending' as const) })) : [],
    usage: parseUsage(data.usage),
  };
}

function toError(code: string | undefined, status: number) {
  if (code === 'rate_limited') return new AgentError('rate_limited');
  if (code === 'daily_limit') return new AgentError('daily_limit');
  if (code === 'blocked') return new AgentError('blocked');
  if (code === 'images_unavailable') return new AgentError('images_unavailable');
  if (status === 401) return new AgentError('unauthorized');
  return new AgentError('failed');
}

type StreamEvent =
  | { type: 'text'; text: string }
  | { type: 'status'; tool: string; query?: string }
  | { type: 'done'; reply: Partial<Omit<AgentReply, 'usage'>> & { usage?: unknown } }
  | { type: 'error'; error: string }
  | { type: 'ask'; id: string; ask: Omit<AgentAsk, 'id' | 'seconds'>; seconds: number }
  | { type: 'ask_done'; id: string }
  | { type: 'device'; id: string; command: PhoneCommand }
  | { type: 'waiting' };

// A step for the browser on this phone: carry it out and send the page back to the waiting run.
async function runOnPhone(id: string, command: PhoneCommand) {
  const result = await phoneBrowser.run(command).catch((e) => {
    console.warn('phone browser step failed', e);
    return { note: 'busy' };
  });
  const token = await accessToken();
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${AGENT_URL}/device`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ id, ...result }),
      });
      // 410: nobody is waiting (yet): a very quick answer can get there before the run waits.
      if (res.status !== 410 && res.status < 500) return;
    } catch {
      // Offline for a moment: try again.
    }
    await new Promise((done) => setTimeout(done, 500));
  }
}

// Reads the Worker's server-sent events until the final reply. `alive` is called whenever
// anything arrives, so a run that waits for the user doesn't time out.
async function readStream(body: ReadableStream<Uint8Array>, onProgress: (p: AgentProgress) => void, alive: () => void): Promise<AgentReply> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let ask: AgentAsk | undefined;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    alive();
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const block of events) {
      const line = block.split('\n').find((l) => l.startsWith('data:'));
      if (!line) continue;
      let e: StreamEvent;
      try {
        e = JSON.parse(line.slice(5).trim()) as StreamEvent;
      } catch {
        continue;
      }
      if (e.type === 'text') {
        text = e.text;
        onProgress({ text, ask });
      } else if (e.type === 'status') {
        onProgress({ text, tool: e.tool, query: e.query, ask });
      } else if (e.type === 'ask') {
        ask = { ...e.ask, id: e.id, seconds: e.seconds } as AgentAsk;
        onProgress({ text, ask });
      } else if (e.type === 'ask_done') {
        if (ask?.id === e.id) ask = undefined;
        onProgress({ text, ask });
      } else if (e.type === 'device') {
        void runOnPhone(e.id, e.command);
      } else if (e.type === 'done') {
        const reply = toReply(e.reply);
        if (reply) return reply;
        throw new AgentError('failed');
      } else if (e.type === 'error') {
        throw toError(e.error, 200);
      }
    }
  }
  throw new AgentError('network');
}

export async function askAgent(
  history: AgentTurn[],
  lang: Lang,
  services: AgentService[],
  agents: { research: boolean; mail: boolean; schedule: boolean },
  onProgress?: (p: AgentProgress) => void,
): Promise<AgentReply> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Signed-in users send their Supabase access token; the Worker checks it and counts limits per account.
  const token = await accessToken();
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  };

  try {
    // expo/fetch can read a response as it arrives on iOS and Android; on the web it is the browser's fetch.
    const res = await streamingFetch(`${AGENT_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ messages: trim(history), lang, services, agents, timeZone, stream: !!onProgress, phoneBrowser: ownBrowser, launcher }),
      signal: controller.signal,
    });

    if (res.ok && onProgress && res.body && res.headers.get('content-type')?.includes('text/event-stream')) {
      return await readStream(res.body as ReadableStream<Uint8Array>, onProgress, alive);
    }
    const data = (await res.json().catch(() => ({}))) as Partial<Omit<AgentReply, 'usage'>> & { error?: string; usage?: unknown };
    const reply = res.ok ? toReply(data) : null;
    if (reply) return reply;
    throw toError(data.error, res.status);
  } catch (e) {
    if (e instanceof AgentError) throw e;
    throw new AgentError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    phoneBrowser.finish();
    clearTimeout(timer);
  }
}

// Sends the answer to a secure card to the run that is waiting for it. Values go over HTTPS to
// the Worker only; they are never put in the conversation or stored in the app.
export async function answerAsk(
  id: string,
  answer: { values?: Record<string, string>; save?: boolean; approved?: boolean; cancelled?: boolean },
): Promise<'ok' | 'expired' | 'failed'> {
  const token = await accessToken();
  try {
    const res = await fetch(`${AGENT_URL}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ id, ...answer }),
    });
    return res.ok ? 'ok' : res.status === 410 ? 'expired' : 'failed';
  } catch {
    return 'failed';
  }
}

// Connects Naver Mail: the Worker checks the login against Naver's IMAP server and keeps it
// encrypted. The password is not kept in the app.
export async function connectNaverMail(user: string, password: string): Promise<'connected' | 'login' | 'limit' | 'failed'> {
  try {
    const { ok, data } = await post<{ email?: string }>('/connections/naver', { user, password });
    if (ok) return 'connected';
    return data.error === 'naver_login' ? 'login' : data.error === 'connection_limit' ? 'limit' : 'failed';
  } catch {
    return 'failed';
  }
}

export async function disconnectNaverMail(): Promise<void> {
  await post('/connections/naver/disconnect', {}).catch(() => null);
}

// Sites the agent's browser stays signed in to (cookies kept encrypted on the agent server).
export async function fetchSessions(): Promise<{ site: string; savedAt: string }[] | null> {
  if (!AGENT_URL) return null;
  try {
    const { ok, data } = await post<{ sessions?: { site: string; savedAt: string }[] }>('/sessions', {});
    return ok && data.sessions ? data.sessions : null;
  } catch {
    return null;
  }
}

export async function deleteSession(site: string): Promise<boolean> {
  try {
    return (await post('/sessions/delete', { site })).ok;
  } catch {
    return false;
  }
}

// ---- Briefings and drafts the agent makes on its own ----

export type AutomationSettings = { briefing: boolean; drafts: boolean; lang: 'en' | 'ko'; timeZone: string; hour?: number; unlimited: boolean };
export type AutomationItem = {
  id: string;
  kind: 'briefing' | 'drafts';
  title: string;
  text: string;
  sources: AgentSource[];
  actions: PendingAction[];
  createdAt: number;
  opened: boolean;
};
export type AutomationPlan = { unlimited: boolean; freeDraftsPerDay: number };
export type AutomationState = { settings: AutomationSettings; items: AutomationItem[]; plan: AutomationPlan };

export async function fetchAutomation(): Promise<AutomationState | null> {
  if (!AGENT_URL) return null;
  try {
    const { ok, data } = await post<AutomationState>('/automation', {});
    return ok ? data : null;
  } catch {
    return null;
  }
}

export async function saveAutomation(change: Partial<Pick<AutomationSettings, 'briefing' | 'drafts' | 'lang' | 'timeZone' | 'hour'>>) {
  try {
    const { ok, data } = await post<{ settings: AutomationSettings }>('/automation/settings', change);
    return ok ? data.settings : null;
  } catch {
    return null;
  }
}

// Runs one now (the free plan: once a day each). Takes a while: the agent reads mail and writes.
export async function runAutomationNow(kind: 'briefing' | 'drafts') {
  try {
    const { ok, data } = await post<{ result: 'ok' | 'empty' | 'limit' | 'busy' | 'failed'; items?: AutomationItem[] }>('/automation/run', { kind });
    if (!ok && data.error === 'rate_limited') return { result: 'limit' as const, items: null };
    return { result: data.result ?? ('failed' as const), items: data.items ?? null };
  } catch {
    return { result: 'failed' as const, items: null };
  }
}

export async function markAutomationOpened(id: string) {
  await post('/automation/open', { id }).catch(() => {});
}

export async function deleteAutomationItem(id: string) {
  try {
    return (await post('/automation/delete', { id })).ok;
  } catch {
    return false;
  }
}
