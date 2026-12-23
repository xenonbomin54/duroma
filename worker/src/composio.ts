// Other apps (Slack, Notion, GitHub, … 1000+) through Composio (https://composio.dev).
// Composio holds the OAuth apps and every user's tokens; this Worker only knows the project API key
// (the COMPOSIO_API_KEY secret) and refers to people by their Supabase user id.
//
// Each user gets one Composio session (stored in KV), which gives the agent three things:
//   search  – find the tools for a task across all toolkits, with their input schemas
//   execute – run one tool as that user
//   link    – a connect page for a toolkit
// Google services stay on the Worker's own Google integration (google.ts).

declare global {
  namespace Cloudflare {
    interface Env {
      // Optional. Without it there are no other apps.
      COMPOSIO_API_KEY?: string;
    }
  }
}

const BASE = 'https://backend.composio.dev/api/v3.1';
const TIMEOUT_MS = 20_000;

// Toolkits the Worker covers with its own Google integration.
export const NATIVE_TOOLKITS = ['gmail', 'googlecalendar', 'googledrive', 'googledocs', 'googlesheets', 'googleslides', 'googlecontacts', 'googlepeople'];
const isNative = (slug: string) => NATIVE_TOOLKITS.includes(slug.toLowerCase());

export const composioConfigured = (env: Cloudflare.Env) => !!env.COMPOSIO_API_KEY;

export class ComposioError extends Error {
  constructor(
    public status: number,
    public detail: string,
  ) {
    super(`composio ${status}`);
  }
}

async function api<T>(env: Cloudflare.Env, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'x-api-key': env.COMPOSIO_API_KEY!, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error('composio error', init.method ?? 'GET', path.split('?')[0], res.status, text.slice(0, 300));
    throw new ComposioError(res.status, text.slice(0, 300));
  }
  return (text ? JSON.parse(text) : {}) as T;
}

const sessionKey = (uid: string) => `composio:session:${uid}`;

async function createSession(env: Cloudflare.Env, uid: string) {
  // The app shows its own connect cards, so Composio's in-chat connection tools stay off.
  const made = await api<{ session_id: string }>(env, '/tool_router/session', {
    method: 'POST',
    body: { user_id: uid, manage_connections: { enable: false } },
  });
  await env.GOOGLE_TOKENS.put(sessionKey(uid), made.session_id);
  return made.session_id;
}

// Runs `call` with the user's session; makes a new one if the stored one is gone.
async function withSession<T>(env: Cloudflare.Env, uid: string, call: (id: string) => Promise<T>): Promise<T> {
  const stored = await env.GOOGLE_TOKENS.get(sessionKey(uid));
  if (!stored) return call(await createSession(env, uid));
  try {
    return await call(stored);
  } catch (e) {
    if (e instanceof ComposioError && (e.status === 404 || e.status === 410)) return call(await createSession(env, uid));
    throw e;
  }
}

// ---- Catalog and connections (for the Connections tab) ----

// `oneTap`: Composio holds the sign-in app for it (or it needs none), so the user can connect it.
export type Toolkit = { slug: string; name: string; logo: string | null; description: string; oneTap: boolean };
type ToolkitItem = {
  slug: string;
  name: string;
  no_auth?: boolean;
  composio_managed_auth_schemes?: string[];
  meta?: { logo?: string; description?: string };
};

const toToolkit = (t: ToolkitItem): Toolkit => ({
  slug: t.slug,
  name: t.name,
  logo: t.meta?.logo && /^https:\/\//.test(t.meta.logo) ? t.meta.logo : null,
  description: (t.meta?.description ?? '').slice(0, 160),
  oneTap: oneTap(t),
});

const oneTap = (t: ToolkitItem) => !!t.no_auth || (t.composio_managed_auth_schemes ?? []).length > 0;

// Toolkits a user can connect with one tap: Composio holds the OAuth app (or none is needed).
export async function catalog(env: Cloudflare.Env, search: string, cursor: string | null) {
  const q = new URLSearchParams({ limit: '30', sort_by: 'usage' });
  if (search) q.set('search', search.slice(0, 60));
  if (cursor) q.set('cursor', cursor.slice(0, 200));
  const data = await api<{ items: ToolkitItem[]; next_cursor: string | null }>(env, `/toolkits?${q}`);
  const items = data.items
    .filter((t) => !isNative(t.slug) && oneTap(t))
    .map(toToolkit);
  return { items, next: data.next_cursor ?? null };
}

export type AppConnection = { id: string; toolkit: string; status: string };
type AccountItem = { id: string; toolkit?: { slug?: string }; status?: string };

export async function connections(env: Cloudflare.Env, uid: string): Promise<AppConnection[]> {
  const q = new URLSearchParams({ user_ids: uid, limit: '100' });
  const data = await api<{ items: AccountItem[] }>(env, `/connected_accounts?${q}`);
  return data.items
    .filter((a) => a.toolkit?.slug && !isNative(a.toolkit.slug))
    .map((a) => ({ id: a.id, toolkit: a.toolkit!.slug!, status: a.status ?? 'UNKNOWN' }));
}

export const activeToolkits = (list: AppConnection[]) => [...new Set(list.filter((c) => c.status === 'ACTIVE').map((c) => c.toolkit))];

export async function toolkitInfo(env: Cloudflare.Env, slugs: string[]): Promise<Toolkit[]> {
  if (slugs.length === 0) return [];
  const found = await Promise.all(
    slugs.slice(0, 50).map((s) => api<ToolkitItem>(env, `/toolkits/${encodeURIComponent(s)}`).then(toToolkit, () => null)),
  );
  return found.filter((t): t is Toolkit => !!t);
}

// The connect page for a toolkit. Composio sends the browser to `callback` when it is done.
export async function link(env: Cloudflare.Env, uid: string, toolkit: string, callback: string): Promise<string> {
  if (isNative(toolkit)) throw new ComposioError(400, 'native toolkit');
  return withSession(env, uid, async (id) => {
    const made = await api<{ redirect_url: string }>(env, `/tool_router/session/${id}/link`, {
      method: 'POST',
      body: { toolkit, callback_url: callback },
    });
    return made.redirect_url;
  });
}

// Removes every connection the user has for a toolkit (only theirs: the list is filtered by user).
export async function disconnect(env: Cloudflare.Env, uid: string, toolkit: string) {
  const mine = (await connections(env, uid)).filter((c) => c.toolkit === toolkit);
  await Promise.all(mine.map((c) => api(env, `/connected_accounts/${encodeURIComponent(c.id)}`, { method: 'DELETE' })));
  return mine.length;
}

// ---- Tools for the agent ----

type SearchResponse = {
  success?: boolean;
  error?: string | null;
  results?: { use_case?: string; primary_tool_slugs?: string[]; related_tool_slugs?: string[]; error?: string | null }[];
  tool_schemas?: Record<string, { toolkit?: string; description?: string; input_schema?: unknown; hasFullSchema?: boolean }>;
  toolkit_connection_statuses?: { toolkit?: string; has_active_connection?: boolean }[];
};

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

// A compact answer for the model: the main tools for the task with their inputs, and which apps
// the user still has to connect.
export async function searchTools(env: Cloudflare.Env, uid: string, useCase: string): Promise<string> {
  const data = await withSession(env, uid, (id) =>
    api<SearchResponse>(env, `/tool_router/session/${id}/search`, { method: 'POST', body: { queries: [{ use_case: useCase.slice(0, 1000) }] } }),
  );
  if (data.success === false && data.error) return `Search failed: ${clip(data.error, 200)}`;
  const slugs = [...new Set((data.results ?? []).flatMap((r) => [...(r.primary_tool_slugs ?? []), ...(r.related_tool_slugs ?? []).slice(0, 2)]))]
    .filter((s) => !s.startsWith('COMPOSIO_'))
    .slice(0, 6);
  const tools = slugs
    .map((slug) => {
      const s = data.tool_schemas?.[slug];
      if (!s || isNative(s.toolkit ?? '')) return null;
      return { tool_slug: slug, app: s.toolkit, description: clip(s.description ?? '', 300), input_schema: s.input_schema ?? null };
    })
    .filter(Boolean);
  const apps = (data.toolkit_connection_statuses ?? [])
    .filter((c) => c.toolkit && !isNative(c.toolkit))
    .map((c) => ({ app: c.toolkit, connected: !!c.has_active_connection }));
  if (tools.length === 0) return 'No matching tools in other apps.';
  return clip(JSON.stringify({ tools, apps }), 7000);
}

export type ToolInfo = { slug: string; name: string; toolkit: string; toolkitName: string; logo: string | null; readOnly: boolean };
const infoCache = new Map<string, ToolInfo>();

type ToolItem = { slug: string; name?: string; toolkit?: { slug?: string; name?: string; logo?: string }; tags?: string[] };

// What a tool is, and whether it only reads (Composio's readOnlyHint tag). Anything else needs approval.
export async function toolInfo(env: Cloudflare.Env, slug: string): Promise<ToolInfo | null> {
  const cached = infoCache.get(slug);
  if (cached) return cached;
  const data = await api<{ items: ToolItem[] }>(env, `/tools?${new URLSearchParams({ tool_slugs: slug, limit: '1' })}`);
  const t = data.items.find((x) => x.slug === slug);
  if (!t?.toolkit?.slug) return null;
  const info: ToolInfo = {
    slug,
    name: t.name ?? slug,
    toolkit: t.toolkit.slug,
    toolkitName: t.toolkit.name ?? t.toolkit.slug,
    logo: t.toolkit.logo && /^https:\/\//.test(t.toolkit.logo) ? t.toolkit.logo : null,
    readOnly: (t.tags ?? []).includes('readOnlyHint'),
  };
  infoCache.set(slug, info);
  return info;
}

type ExecuteResponse = { result_type?: 'completed' | 'failed' | 'blocked'; data?: unknown; error?: string | null; message?: string; reason?: string };

export async function execute(env: Cloudflare.Env, uid: string, slug: string, args: Record<string, unknown>) {
  const res = await withSession(env, uid, (id) =>
    api<ExecuteResponse>(env, `/tool_router/session/${id}/execute`, { method: 'POST', body: { tool_slug: slug, arguments: args } }),
  );
  if (res.result_type === 'completed') return { ok: true as const, data: res.data };
  return { ok: false as const, error: res.error ?? res.message ?? res.reason ?? 'failed' };
}

export const validSlug = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_]{2,120}$/.test(s) && !s.startsWith('COMPOSIO_');
export const validToolkit = (s: unknown): s is string => typeof s === 'string' && /^[a-z0-9_-]{1,60}$/.test(s);
