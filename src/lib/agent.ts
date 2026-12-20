import { accessToken } from '@/lib/auth';
import type { Lang } from '@/lib/i18n';

// Client for the duroma agent Worker (worker/). The Worker holds the NVIDIA API key;
// the app only knows its URL. Without EXPO_PUBLIC_AGENT_URL the app falls back to canned replies.
export const AGENT_URL = process.env.EXPO_PUBLIC_AGENT_URL?.replace(/\/+$/, '') ?? '';

export type AgentErrorCode = 'network' | 'timeout' | 'rate_limited' | 'blocked' | 'unauthorized' | 'failed';

export class AgentError extends Error {
  constructor(public code: AgentErrorCode) {
    super(code);
  }
}

// The Worker accepts at most 30 messages; keep the most recent ones that fit.
const MAX_MESSAGES = 30;
const MAX_TOTAL = 20000;
// Up to three web searches plus four model calls; allow more than a plain model call.
// The Worker may make several model calls (up to 50 s each) for one answer.
const TIMEOUT_MS = 150_000;

export type AgentTurn = { role: 'user' | 'agent'; text: string };
export type AgentService = { id: string; name: string; connected: boolean };
export type AgentSource = { title: string; url: string };
export type ConnectRequest = { service: string; reason: string };
export type SearchUsage = { used: number; limit: number };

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
// `link`: where the result can be opened (a new Doc), once done.
export type PendingAction = (SendEmail | CreateEvent | CreateDoc) & {
  status?: 'pending' | 'done' | 'cancelled' | 'failed';
  link?: string;
};

export type AgentReply = {
  text: string;
  sources: AgentSource[];
  connect: ConnectRequest[];
  actions: PendingAction[];
  usage?: SearchUsage;
};
// `services`: app service ids the granted Google permissions cover (gmail, calendar, drive, contacts).
export type GoogleStatus = { available: boolean; connected: boolean; email: string | null; services?: string[] };

async function authHeaders(): Promise<Record<string, string>> {
  const token = await accessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function post<T>(path: string, body: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  const res = await fetch(`${AGENT_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as T & { error?: string } };
}

export async function fetchConnections(): Promise<GoogleStatus | null> {
  if (!AGENT_URL) return null;
  try {
    const res = await fetch(`${AGENT_URL}/connections`, { headers: await authHeaders() });
    if (!res.ok) return null;
    const data = (await res.json()) as { google?: GoogleStatus };
    return data.google ?? null;
  } catch {
    return null;
  }
}

// The Google consent page to open; it returns to `returnTo` with ?google=connected|cancelled|error.
export async function googleConnectUrl(returnTo: string): Promise<string> {
  const { ok, data } = await post<{ url?: string }>('/oauth/google/start', { returnTo });
  if (!ok || !data.url) throw new AgentError('failed');
  return data.url;
}

export async function disconnectGoogle(): Promise<void> {
  const { ok } = await post('/connections/google/disconnect', {});
  if (!ok) throw new AgentError('failed');
}

// Carries out an action the user approved.
export async function runApproved(action: PendingAction): Promise<{ link?: string }> {
  const { ok, data } = await post<{ result?: { link?: string } }>('/actions/run', { action });
  if (!ok) throw new AgentError(data.error === 'rate_limited' ? 'rate_limited' : 'failed');
  return { link: data.result?.link || undefined };
}

function parseUsage(v: unknown): SearchUsage | undefined {
  const s = (v as { searches?: { used?: unknown; limit?: unknown } } | undefined)?.searches;
  return s && typeof s.used === 'number' && typeof s.limit === 'number' ? { used: s.used, limit: s.limit } : undefined;
}

// Today's web searches for the signed-in user (or this device's IP in demo mode).
export async function fetchUsage(): Promise<SearchUsage | undefined> {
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
    total += history[i].text.length;
    if (total > MAX_TOTAL) break;
    kept.unshift(history[i]);
  }
  // The model API expects the conversation to open with the user.
  while (kept.length > 0 && kept[0].role !== 'user') kept.shift();
  return kept;
}

export async function askAgent(
  history: AgentTurn[],
  lang: Lang,
  services: AgentService[],
  agents: { research: boolean; mail: boolean; schedule: boolean },
): Promise<AgentReply> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Signed-in users send their Supabase access token; the Worker checks it and counts limits per account.
  const token = await accessToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${AGENT_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ messages: trim(history), lang, services, agents, timeZone }),
      signal: controller.signal,
    });
  } catch {
    throw new AgentError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => ({}))) as Partial<Omit<AgentReply, 'usage'>> & { error?: string; usage?: unknown };
  if (res.ok && data.text) {
    return {
      text: data.text,
      sources: Array.isArray(data.sources) ? data.sources.filter((s) => /^https?:\/\//.test(s?.url ?? '')) : [],
      connect: Array.isArray(data.connect) ? data.connect : [],
      actions: Array.isArray(data.actions) ? data.actions.map((a) => ({ ...a, status: 'pending' as const })) : [],
      usage: parseUsage(data.usage),
    };
  }
  if (data.error === 'rate_limited') throw new AgentError('rate_limited');
  if (data.error === 'blocked') throw new AgentError('blocked');
  if (res.status === 401) throw new AgentError('unauthorized');
  throw new AgentError('failed');
}
