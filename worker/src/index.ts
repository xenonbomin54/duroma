// duroma agent proxy.
// The app sends the conversation here; this Worker adds the Gemini API key (a Worker secret)
// and the system instruction, calls Gemini and returns the reply text.
// The key never ships inside the app.

declare global {
  namespace Cloudflare {
    interface Env {
      GEMINI_API_KEY: string;
    }
  }
}

type Lang = 'en' | 'ko';
type IncomingMessage = { role: 'user' | 'agent'; text: string };
type ChatRequest = { messages: IncomingMessage[]; lang?: Lang; services?: string[] };

const MAX_MESSAGES = 30;
const MAX_TEXT = 4000;
const MAX_TOTAL = 20000;
const UPSTREAM_TIMEOUT_MS = 25_000;

function systemInstruction(lang: Lang, services: string[]) {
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
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
};

async function askGemini(req: ChatRequest, env: Cloudflare.Env): Promise<{ text: string } | { error: string; status: number }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: systemInstruction(req.lang ?? 'en', req.services ?? []) }] },
    contents: req.messages.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })),
    generationConfig: { maxOutputTokens: 1024 },
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    console.error('gemini request failed', e);
    return { error: 'upstream_unreachable', status: 504 };
  }

  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    // Log the upstream detail for us; the app only gets a code.
    console.error('gemini error', res.status, data.error?.status, data.error?.message);
    return { error: res.status === 429 ? 'rate_limited' : 'upstream_error', status: res.status === 429 ? 429 : 502 };
  }
  if (data.promptFeedback?.blockReason) return { error: 'blocked', status: 422 };

  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();
  if (!text) {
    console.error('gemini empty reply', candidate?.finishReason);
    return { error: candidate?.finishReason === 'SAFETY' ? 'blocked' : 'empty_reply', status: 502 };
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
    if (!env.GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY is not set');
      return json({ error: 'not_configured' }, 500, cors);
    }

    const req = parse(await request.json().catch(() => null));
    if (!req) return json({ error: 'bad_request' }, 400, cors);

    const result = await askGemini(req, env);
    return 'text' in result ? json({ text: result.text }, 200, cors) : json({ error: result.error }, result.status, cors);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
