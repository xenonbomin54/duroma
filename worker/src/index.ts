// duroma agent proxy.
// The app sends the conversation here; this Worker adds the NVIDIA API key (a Worker secret)
// and the system prompt, calls the hosted NVIDIA NIM chat API and returns the reply text.
// The key never ships inside the app.

declare global {
  namespace Cloudflare {
    interface Env {
      NVIDIA_API_KEY: string;
    }
  }
}

const NIM_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

type Lang = 'en' | 'ko';
type IncomingMessage = { role: 'user' | 'agent'; text: string };
type ChatRequest = { messages: IncomingMessage[]; lang?: Lang; services?: string[] };

const MAX_MESSAGES = 30;
const MAX_TEXT = 4000;
const MAX_TOTAL = 20000;
const UPSTREAM_TIMEOUT_MS = 25_000;
const RETRY_AFTER_SECONDS = '60';

function systemPrompt(lang: Lang, services: string[]) {
  const connected = services.length > 0 ? services.join(', ') : 'none';
  return [
    'You are duroma, a personal AI agent inside a mobile app.',
    'You help with email, calendar, research, writing, planning and code review.',
    `Services the user has connected: ${connected}. You cannot access them yet;`,
    'if a request needs one, say what you would do once access is wired in instead of inventing results.',
    'Keep answers short and plain: a few sentences or a short list. No markdown headings or tables.',
    lang === 'ko' ? 'Answer in Korean unless the user writes in another language.' : 'Answer in the language the user writes in.',
  ].join(' ');
}

function parse(body: unknown): ChatRequest | null {
  if (!body || typeof body !== 'object') return null;
  const { messages, lang, services } = body as Record<string, unknown>;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) return null;

  let total = 0;
  for (const m of messages) {
    if (!m || typeof m !== 'object') return null;
    const { role, text } = m as Record<string, unknown>;
    if ((role !== 'user' && role !== 'agent') || typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return null;
    total += text.length;
  }
  if (total > MAX_TOTAL || messages[messages.length - 1].role !== 'user') return null;

  return {
    messages: messages as IncomingMessage[],
    lang: lang === 'ko' ? 'ko' : 'en',
    services: Array.isArray(services) ? services.filter((s): s is string => typeof s === 'string').slice(0, 20) : [],
  };
}

function corsHeaders(request: Request, env: Cloudflare.Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!origin) return {};
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  if (!allowed.includes('*') && !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers': 'Retry-After',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

// Two limits: one per client so a single caller can't drain the budget, and one shared by everyone
// so the total model spend stays bounded. The client key is the IP (the app has no accounts yet),
// so people behind the same IP share a limit.
async function checkLimits(request: Request, env: Cloudflare.Env): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const client = await env.CLIENT_LIMITER.limit({ key: `chat:${ip}` });
  if (!client.success) return false;
  const global = await env.GLOBAL_LIMITER.limit({ key: 'chat:all' });
  return global.success;
}

function json(data: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

type NimResponse = {
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  title?: string;
  detail?: string;
  status?: number;
};

// NIM wants alternating user/assistant turns. A failed reply can leave two user turns in a row
// (the app drops error notices from history), so merge neighbours with the same role.
function toNimMessages(messages: IncomingMessage[]) {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages) {
    const role = m.role === 'user' ? 'user' : 'assistant';
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += `\n\n${m.text}`;
    else out.push({ role, content: m.text });
  }
  return out;
}

// Reasoning models may prepend their thinking; the app only shows the answer.
const stripThinking = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

async function askModel(req: ChatRequest, env: Cloudflare.Env): Promise<{ text: string } | { error: string; status: number }> {
  const body = {
    model: env.NIM_MODEL,
    messages: [
      { role: 'system', content: systemPrompt(req.lang ?? 'en', req.services ?? []) },
      ...toNimMessages(req.messages),
    ],
    max_tokens: 1024,
    temperature: 0.4,
    stream: false,
  };

  let res: Response;
  try {
    res = await fetch(NIM_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${env.NVIDIA_API_KEY}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    console.error('nim request failed', e);
    return { error: 'upstream_unreachable', status: 504 };
  }

  const data = (await res.json().catch(() => ({}))) as NimResponse;
  if (!res.ok) {
    // Log the upstream detail for us; the app only gets a code.
    console.error('nim error', res.status, data.title, data.detail);
    return { error: res.status === 429 ? 'rate_limited' : 'upstream_error', status: res.status === 429 ? 429 : 502 };
  }

  const choice = data.choices?.[0];
  const text = stripThinking(choice?.message?.content ?? '');
  if (!text) {
    console.error('nim empty reply', choice?.finish_reason);
    return { error: 'empty_reply', status: 502 };
  }
  return { text };
}

export default {
  async fetch(request, env): Promise<Response> {
    const cors = corsHeaders(request, env);
    const { pathname } = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (pathname === '/health') return json({ ok: true }, 200, cors);
    if (pathname !== '/chat') return json({ error: 'not_found' }, 404, cors);
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors);

    if (request.headers.get('Origin') && !cors['Access-Control-Allow-Origin']) {
      return json({ error: 'origin_not_allowed' }, 403, cors);
    }
    if (!env.NVIDIA_API_KEY) {
      console.error('NVIDIA_API_KEY is not set');
      return json({ error: 'not_configured' }, 500, cors);
    }

    const req = parse(await request.json().catch(() => null));
    if (!req) return json({ error: 'bad_request' }, 400, cors);

    if (!(await checkLimits(request, env))) {
      return json({ error: 'rate_limited' }, 429, { ...cors, 'Retry-After': RETRY_AFTER_SECONDS });
    }

    const result = await askModel(req, env);
    return 'text' in result ? json({ text: result.text }, 200, cors) : json({ error: result.error }, result.status, cors);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
