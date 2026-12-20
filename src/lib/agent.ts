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
const TIMEOUT_MS = 90_000;

export type AgentTurn = { role: 'user' | 'agent'; text: string };
export type AgentService = { id: string; name: string; connected: boolean };
export type AgentSource = { title: string; url: string };
export type ConnectRequest = { service: string; reason: string };
export type AgentReply = { text: string; sources: AgentSource[]; connect: ConnectRequest[] };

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

export async function askAgent(history: AgentTurn[], lang: Lang, services: AgentService[]): Promise<AgentReply> {
  // Signed-in users send their Supabase access token; the Worker checks it and counts limits per account.
  const token = await accessToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${AGENT_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ messages: trim(history), lang, services }),
      signal: controller.signal,
    });
  } catch {
    throw new AgentError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => ({}))) as Partial<AgentReply> & { error?: string };
  if (res.ok && data.text) {
    return {
      text: data.text,
      sources: Array.isArray(data.sources) ? data.sources.filter((s) => /^https?:\/\//.test(s?.url ?? '')) : [],
      connect: Array.isArray(data.connect) ? data.connect : [],
    };
  }
  if (data.error === 'rate_limited') throw new AgentError('rate_limited');
  if (data.error === 'blocked') throw new AgentError('blocked');
  if (res.status === 401) throw new AgentError('unauthorized');
  throw new AgentError('failed');
}
