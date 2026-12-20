import type { Lang } from '@/lib/i18n';

// Client for the duroma agent Worker (worker/). The Worker holds the NVIDIA API key;
// the app only knows its URL. Without EXPO_PUBLIC_AGENT_URL the app falls back to canned replies.
export const AGENT_URL = process.env.EXPO_PUBLIC_AGENT_URL?.replace(/\/+$/, '') ?? '';

export type AgentErrorCode = 'network' | 'timeout' | 'rate_limited' | 'blocked' | 'failed';

export class AgentError extends Error {
  constructor(public code: AgentErrorCode) {
    super(code);
  }
}

// The Worker accepts at most 30 messages; keep the most recent ones that fit.
const MAX_MESSAGES = 30;
const MAX_TOTAL = 20000;
const TIMEOUT_MS = 30_000;

export type AgentTurn = { role: 'user' | 'agent'; text: string };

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

export async function askAgent(history: AgentTurn[], lang: Lang, services: string[]): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${AGENT_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: trim(history), lang, services }),
      signal: controller.signal,
    });
  } catch {
    throw new AgentError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (res.ok && data.text) return data.text;
  if (data.error === 'rate_limited') throw new AgentError('rate_limited');
  if (data.error === 'blocked') throw new AgentError('blocked');
  throw new AgentError('failed');
}
