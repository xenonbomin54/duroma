// duroma agent proxy.
// The app sends the conversation here; this Worker adds the API keys (Worker secrets) and the
// system prompt, then runs a short tool loop against the hosted NVIDIA NIM chat API:
//   - web_search: the model decides when a question needs fresh information; we search with Tavily.
//   - request_connection: the model asks the user to connect a service it needs; the app shows a card.
// The keys never ship inside the app.

declare global {
  namespace Cloudflare {
    interface Env {
      NVIDIA_API_KEY: string;
      // Optional. Without it the model gets no web_search tool.
      TAVILY_API_KEY?: string;
    }
  }
}

const NIM_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const TAVILY_URL = 'https://api.tavily.com/search';

type Lang = 'en' | 'ko';
type IncomingMessage = { role: 'user' | 'agent'; text: string };
type Service = { id: string; name: string; connected: boolean };
type ChatRequest = { messages: IncomingMessage[]; lang: Lang; services: Service[] };
type Source = { title: string; url: string };
type ConnectRequest = { service: string; reason: string };
type Reply = { text: string; sources: Source[]; connect: ConnectRequest[] };

const MAX_MESSAGES = 30;
const MAX_TEXT = 4000;
const MAX_TOTAL = 20000;
const UPSTREAM_TIMEOUT_MS = 25_000;
const RETRY_AFTER_SECONDS = '60';
// Model calls per chat request: up to three rounds of tools, then a final answer.
const MAX_ROUNDS = 4;
// Web searches per chat request. The model labels the question on its first search:
// quick (a simple fact, today's weather) gets one search, deep (comparisons, multi-part research) up to three.
const SEARCH_BUDGET = { quick: 1, deep: 3 } as const;
const SEARCH_RESULTS = 5;
const MAX_SOURCES = 6;

function systemPrompt(req: ChatRequest, canSearch: boolean) {
  const connected = req.services.filter((s) => s.connected).map((s) => s.name);
  const missing = req.services.filter((s) => !s.connected).map((s) => `${s.name} (${s.id})`);
  return [
    'You are duroma, a personal AI agent inside a mobile app.',
    'You help with email, calendar, research, writing, planning and code review.',
    `Today is ${new Date().toISOString().slice(0, 10)}.`,
    canSearch
      ? 'Call web_search when the answer depends on current or recent information (news, weather, prices, schedules, events, releases) or on facts you are unsure of. Do not search for greetings, opinions, writing help or stable general knowledge. Set depth to quick for a simple question one search can answer (you get 1 search), or deep for comparisons, multi-part or research questions (up to 3 searches in total). Base the answer on the results; the app shows the source links, so do not paste URLs.'
      : 'You cannot browse the web; say so when a question needs current information.',
    `Connected services: ${connected.length > 0 ? connected.join(', ') : 'none'}.`,
    'You cannot read or act in any service yet, even connected ones: never invent their contents and never promise to send, post or change anything. Offer a draft the user can use instead.',
    missing.length > 0
      ? `Not connected: ${missing.join(', ')}. When a request needs one of these, call request_connection for it (once per service) and briefly tell the user why.`
      : '',
    'Keep answers short and plain: a few sentences or a short list. No markdown headings or tables.',
    req.lang === 'ko' ? 'Answer in Korean unless the user writes in another language.' : 'Answer in the language the user writes in.',
  ]
    .filter(Boolean)
    .join(' ');
}

function tools(req: ChatRequest, canSearch: boolean) {
  const list: unknown[] = [];
  if (canSearch) {
    list.push({
      type: 'function',
      function: {
        name: 'web_search',
        description: 'Search the web for current or recent information. Returns the top results with short excerpts.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'A focused search query, in the language most likely to find good results.' },
            depth: {
              type: 'string',
              enum: ['quick', 'deep'],
              description: 'quick: a simple question one search answers. deep: comparisons, multi-part or research questions. Decided on the first search.',
            },
            topic: { type: 'string', enum: ['general', 'news'], description: 'Use news for recent events.' },
            time_range: {
              type: 'string',
              enum: ['day', 'week', 'month', 'year'],
              description: 'Only return pages from this recent period. Use it for "today", "this week" and similar.',
            },
          },
          required: ['query', 'depth'],
        },
      },
    });
  }
  const missing = req.services.filter((s) => !s.connected).map((s) => s.id);
  if (missing.length > 0) {
    list.push({
      type: 'function',
      function: {
        name: 'request_connection',
        description: 'Ask the user to connect a service that is needed for their request. The app shows a Connect button.',
        parameters: {
          type: 'object',
          properties: {
            service: { type: 'string', enum: missing },
            reason: { type: 'string', description: 'One short sentence, in the user’s language, on why it is needed.' },
          },
          required: ['service', 'reason'],
        },
      },
    });
  }
  return list;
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

  const validServices = (Array.isArray(services) ? services : [])
    .filter(
      (s): s is Service =>
        !!s &&
        typeof s === 'object' &&
        typeof s.id === 'string' &&
        /^[a-z0-9_-]{1,32}$/.test(s.id) &&
        typeof s.name === 'string' &&
        s.name.length <= 40 &&
        typeof s.connected === 'boolean',
    )
    .slice(0, 20);

  return {
    messages: messages as IncomingMessage[],
    lang: lang === 'ko' ? 'ko' : 'en',
    services: validServices,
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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Expose-Headers': 'Retry-After',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

// Who is calling: the Supabase user when accounts are on, otherwise the IP.
// Returns null when accounts are on and the token is missing or invalid.
async function identify(request: Request, env: Cloudflare.Env): Promise<string | null> {
  // Typed as the literal in wrangler.jsonc; it is set per deployment.
  const base = (env.SUPABASE_URL as string).replace(/\/+$/, '');
  if (!base) return `ip:${request.headers.get('CF-Connecting-IP') ?? 'unknown'}`;
  const auth = request.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/.test(auth)) return null;
  // Ask Supabase Auth: works with both the new signing keys and legacy JWT secrets,
  // and rejects tokens of users who signed out or were deleted.
  try {
    const res = await fetch(`${base}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_KEY as string, Authorization: auth },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string };
    return user.id ? `user:${user.id}` : null;
  } catch (e) {
    console.error('supabase auth check failed', e);
    return null;
  }
}

// Two limits: one per caller so a single user can't drain the budget, and one shared by everyone
// so the total model spend stays bounded.
async function checkLimits(caller: string, env: Cloudflare.Env): Promise<boolean> {
  const client = await env.CLIENT_LIMITER.limit({ key: `chat:${caller}` });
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

type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
type NimMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
type NimResponse = {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] }; finish_reason?: string | null }[];
  title?: string;
  detail?: string;
};

// NIM wants alternating user/assistant turns. A failed reply can leave two user turns in a row
// (the app drops error notices from history), so merge neighbours with the same role.
function toNimMessages(messages: IncomingMessage[]): NimMessage[] {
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

// When tools are withheld some models still write a tool call as text (e.g. `<function=web_search>…`).
// Treat that as "no answer" rather than showing it to the user.
const stripToolMarkup = (text: string) =>
  text
    .replace(/<function=[\s\S]*?<\/function>/g, '')
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '')
    .trim();

class UpstreamError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

async function callNim(messages: NimMessage[], toolList: unknown[], env: Cloudflare.Env) {
  const body: Record<string, unknown> = { model: env.NIM_MODEL, messages, max_tokens: 1024, temperature: 0.4, stream: false };
  if (toolList.length > 0) {
    body.tools = toolList;
    body.tool_choice = 'auto';
  }

  let res: Response;
  try {
    res = await fetch(NIM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${env.NVIDIA_API_KEY}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    console.error('nim request failed', e);
    throw new UpstreamError('upstream_unreachable', 504);
  }

  const data = (await res.json().catch(() => ({}))) as NimResponse;
  if (!res.ok) {
    // Log the upstream detail for us; the app only gets a code.
    console.error('nim error', res.status, data.title, data.detail);
    throw res.status === 429 ? new UpstreamError('rate_limited', 429) : new UpstreamError('upstream_error', 502);
  }
  return data.choices?.[0];
}

type TavilyResult = { title?: string; url?: string; content?: string; published_date?: string | null };

const TIME_RANGES = ['day', 'week', 'month', 'year'];

async function webSearch(query: string, topic: string, timeRange: string | undefined, env: Cloudflare.Env): Promise<{ text: string; sources: Source[] }> {
  try {
    const res = await fetch(TAVILY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.TAVILY_API_KEY}` },
      body: JSON.stringify({
        query: query.slice(0, 400),
        topic: topic === 'news' ? 'news' : 'general',
        search_depth: 'basic',
        max_results: SEARCH_RESULTS,
        include_answer: false,
        // News without a range can return year-old articles.
        time_range: timeRange && TIME_RANGES.includes(timeRange) ? timeRange : topic === 'news' ? 'week' : undefined,
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error('tavily error', res.status, await res.text().catch(() => ''));
      return { text: 'Search failed. Answer from what you know and say the search did not work.', sources: [] };
    }
    const data = (await res.json()) as { results?: TavilyResult[] };
    const results = (data.results ?? []).filter((r) => r.url && r.title);
    if (results.length === 0) return { text: 'No results found.', sources: [] };
    return {
      text: results
        .map((r, i) => `[${i + 1}] ${r.title}${r.published_date ? ` (${r.published_date})` : ''}\n${r.url}\n${(r.content ?? '').slice(0, 800)}`)
        .join('\n\n'),
      sources: results.map((r) => ({ title: r.title!, url: r.url! })),
    };
  } catch (e) {
    console.error('tavily request failed', e);
    return { text: 'Search failed. Answer from what you know and say the search did not work.', sources: [] };
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// Daily search allowance per caller (account, or IP in demo mode). KV is eventually consistent,
// so parallel requests from one client can go slightly over; that is acceptable for a free quota.
type SearchQuota = { key: string; used: number; limit: number };

async function readQuota(caller: string, env: Cloudflare.Env): Promise<SearchQuota> {
  const key = `search:${new Date().toISOString().slice(0, 10)}:${caller}`;
  const used = Number((await env.SEARCH_USAGE.get(key)) ?? 0) || 0;
  const limit = Number(env.DAILY_SEARCH_LIMIT) || 0;
  return { key, used, limit };
}

async function addSearches(quota: SearchQuota, count: number, env: Cloudflare.Env) {
  if (count > 0) await env.SEARCH_USAGE.put(quota.key, String(quota.used + count), { expirationTtl: 2 * 24 * 60 * 60 });
}

async function runAgent(req: ChatRequest, env: Cloudflare.Env, quota: SearchQuota): Promise<Reply & { searches: number }> {
  const dailyLeft = Math.max(0, quota.limit - quota.used);
  const canSearch = !!env.TAVILY_API_KEY && dailyLeft > 0;
  const quotaSpent = !!env.TAVILY_API_KEY && dailyLeft === 0;
  const toolList = tools(req, canSearch);
  const system = systemPrompt(req, canSearch) + (quotaSpent ? ` Web search is off for now: the user has used today’s ${quota.limit} free searches, which reset at midnight UTC. If a question needs current information, tell them exactly that in one short sentence (not that you can never browse), then answer from what you know.` : '');
  const messages: NimMessage[] = [{ role: 'system', content: system }, ...toNimMessages(req.messages)];
  const sources: Source[] = [];
  const connect: ConnectRequest[] = [];
  const missingIds = new Set(req.services.filter((s) => !s.connected).map((s) => s.id));
  // Set by the first search call; until then the deep budget is the ceiling.
  let budget: number | null = null;
  let searches = 0;
  const searchLeft = () => Math.min((budget ?? SEARCH_BUDGET.deep) - searches, dailyLeft - searches);

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    // Last round: no tools, and an explicit nudge, so the model has to answer with what it has.
    const last = round === MAX_ROUNDS;
    if (last && messages[messages.length - 1].role === 'tool') {
      messages.push({ role: 'user', content: 'Answer my question now using the results above. Do not search again.' });
    }
    // Once the search budget is spent, stop offering the tool.
    const offered = searchLeft() > 0 ? toolList : toolList.filter((t) => (t as { function: { name: string } }).function.name !== 'web_search');
    const choice = await callNim(messages, last ? [] : offered, env);
    const calls = last ? [] : (choice?.message?.tool_calls ?? []);

    if (calls.length === 0) {
      const text = stripToolMarkup(stripThinking(choice?.message?.content ?? ''));
      if (!text) {
        console.error('nim empty reply', choice?.finish_reason);
        throw new UpstreamError('empty_reply', 502);
      }
      return { text, sources: sources.slice(0, MAX_SOURCES), connect, searches };
    }

    messages.push({ role: 'assistant', content: choice?.message?.content ?? null, tool_calls: calls });

    // Searches in one round run in parallel; calls past the budget are refused.
    const results = calls.map(async (call): Promise<string> => {
      const args = parseArgs(call.function.arguments);

      if (call.function.name === 'web_search' && canSearch && typeof args.query === 'string' && args.query.trim()) {
        if (budget === null) budget = args.depth === 'deep' ? SEARCH_BUDGET.deep : SEARCH_BUDGET.quick;
        if (searchLeft() <= 0) return 'Search limit reached for this question. Answer with the results you already have.';
        searches++;
        const found = await webSearch(
          args.query,
          String(args.topic ?? 'general'),
          typeof args.time_range === 'string' ? args.time_range : undefined,
          env,
        );
        for (const s of found.sources) if (!sources.some((x) => x.url === s.url)) sources.push(s);
        return searchLeft() > 0 ? found.text : `${found.text}\n\nThat was your last search for this question; answer now.`;
      } else if (call.function.name === 'request_connection' && typeof args.service === 'string' && missingIds.has(args.service)) {
        if (!connect.some((c) => c.service === args.service)) {
          connect.push({ service: args.service, reason: String(args.reason ?? '').slice(0, 200) });
        }
        return 'The app now shows the user a button to connect this service. Do not name the button or repeat the request; continue your answer.';
      }
      return 'This tool is not available. Continue without it.';
    });
    const contents = await Promise.all(results);
    calls.forEach((call, i) => messages.push({ role: 'tool', tool_call_id: call.id, content: contents[i] }));
    console.log('round', round, 'searches', searches, 'budget', budget);
  }
  throw new UpstreamError('empty_reply', 502);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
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

    const caller = await identify(request, env);
    if (!caller) return json({ error: 'unauthorized' }, 401, cors);

    if (!(await checkLimits(caller, env))) {
      return json({ error: 'rate_limited' }, 429, { ...cors, 'Retry-After': RETRY_AFTER_SECONDS });
    }

    try {
      const quota = await readQuota(caller, env);
      const { searches, ...reply } = await runAgent(req, env, quota);
      ctx.waitUntil(addSearches(quota, searches, env));
      return json(reply, 200, cors);
    } catch (e) {
      if (e instanceof UpstreamError) return json({ error: e.code }, e.status, cors);
      console.error('agent failed', e);
      return json({ error: 'upstream_error' }, 502, cors);
    }
  },
} satisfies ExportedHandler<Cloudflare.Env>;
