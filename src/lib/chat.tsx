import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { AGENT_URL, AgentError, AgentProgress, AgentSource, askAgent, ConnectRequest, PendingAction, runApproved } from '@/lib/agent';
import { useAuth } from '@/lib/auth';
import { Strings, useT } from '@/lib/i18n';
import { appName, openAfterAnswer } from '@/lib/launch';
import { supabase } from '@/lib/supabase';
import { ChatImage, signImages, uploadImages } from '@/lib/images';
import { useWorkspace } from '@/lib/workspace';

// Messages the app sends for the user after they approve cards or connect an app, so the agent
// carries on by itself. Saved as the user's messages, shown as a small note: the first line
// (after the marker) is what the note shows; the rest is the detail the agent reads.
export const NOTE = '[App] ';
export const isNote = (m: Message) => m.from === 'me' && m.text.startsWith(NOTE);
export const noteLine = (m: Message) => m.text.slice(NOTE.length).split('\n')[0];

// On the web the page leaves for a connect page; this remembers which conversation to resume.
const RESUME_KEY = 'duroma.chat.resume';
const RESUME_FOR = 10 * 60 * 1000;
type Resume = { conversation: string; service: string; name: string; at: number };
const storage = () => (Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null);
export const clearResume = () => storage()?.removeItem(RESUME_KEY);
export const pendingResume = (): Resume | null => {
  try {
    const r = JSON.parse(storage()?.getItem(RESUME_KEY) ?? 'null') as Resume | null;
    return r && Date.now() - r.at < RESUME_FOR ? r : null;
  } catch {
    return null;
  }
};

// `failed` marks a reply that is an error notice, not something the agent said.
// `sources` are web pages the agent searched; `connect` are services it asked the user to connect.
export type Message = {
  id: string;
  from: 'me' | 'agent';
  text: string;
  failed?: boolean;
  sources?: AgentSource[];
  connect?: ConnectRequest[];
  // Emails / events the agent prepared; they only happen once the user approves the card.
  actions?: PendingAction[];
  // Pictures the user attached.
  images?: ChatImage[];
  // When it was sent (ms since epoch).
  at: number;
};
export type Conversation = { id: string; title: string; updatedAt: number; messages: Message[] };

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

// Random UUID v4: row ids are made on the device so a message can be shown before it is saved.
function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
const nextId = uuid;

type SeedKey = keyof Strings['seed'];
const seedAges: Record<SeedKey, number> = {
  inbox: 25 * minute,
  trip: 3 * hour,
  pr: 1 * day + 2 * hour,
  week: 3 * day,
};
const isSeed = (id: string): id is SeedKey => id in seedAges;

// The opening exchange of a sample conversation, in the current language.
function seedOpening(id: SeedKey, t: Strings): Message[] {
  const at = Date.now() - seedAges[id];
  return [
    { id: `${id}-a`, from: 'me', text: t.seed[id].me, at },
    { id: `${id}-b`, from: 'agent', text: t.seed[id].agent, at },
  ];
}

function seed(t: Strings): Conversation[] {
  const now = Date.now();
  return (Object.keys(seedAges) as SeedKey[]).map((id) => ({
    id,
    title: t.seed[id].title,
    updatedAt: now - seedAges[id],
    messages: seedOpening(id, t),
  }));
}

// Canned replies, used when no agent Worker is configured (EXPO_PUBLIC_AGENT_URL unset).
function cannedReply(text: string, t: Strings) {
  const s = text.toLowerCase();
  if (/mail|inbox|email|메일/.test(s)) return t.replies.mail;
  if (/calendar|meeting|schedule|일정|회의|미팅/.test(s)) return t.replies.calendar;
  if (/summar|요약/.test(s)) return t.replies.summary;
  return t.replies.fallback;
}

type MessageRow = {
  id: string;
  role: 'user' | 'agent';
  text: string;
  sources: AgentSource[] | null;
  connect: ConnectRequest[] | null;
  actions?: PendingAction[] | null;
  images?: string[] | null;
  failed: boolean;
  created_at: string;
};
type ConversationRow = { id: string; title: string; updated_at: string; messages: MessageRow[] };

const fromRow = (c: ConversationRow): Conversation => ({
  id: c.id,
  title: c.title,
  updatedAt: Date.parse(c.updated_at),
  messages: c.messages.map((m) => ({
    id: m.id,
    from: m.role === 'user' ? 'me' : 'agent',
    text: m.text,
    failed: m.failed || undefined,
    sources: m.sources ?? undefined,
    connect: m.connect ?? undefined,
    actions: m.actions ?? undefined,
    // Shown once their signed links arrive (see the history load).
    images: m.images?.length ? m.images.map((path) => ({ uri: '', path })) : undefined,
    at: Date.parse(m.created_at),
  })),
});

// How many recent conversations to load. The dashboard counts what is loaded.
const LOAD_LIMIT = 100;

type Chat = {
  // false while a signed-in user's history is loading.
  loaded: boolean;
  conversations: Conversation[];
  current: Conversation | null;
  thinking: boolean;
  // The answer being written in the open conversation: text so far, or the tool in use.
  live: AgentProgress | null;
  send: (text: string, images?: ChatImage[]) => void;
  // Starts a new conversation with this message (from a suggestion elsewhere in the app).
  sendNew: (text: string) => void;
  open: (id: string) => void;
  startNew: () => void;
  // Approve (run) or cancel a card the agent prepared. Once every card in the message is decided,
  // the agent hears how it went and carries on.
  decide: (messageId: string, actionId: string, approve: boolean) => Promise<void>;
  // Connects a service or app (app:<toolkit>) the agent asked for, then lets the agent carry on.
  connectFor: (service: string, name: string) => Promise<void>;
  // A service connected from its own form in the chat (Naver Mail): the agent carries on.
  connectedFor: (name: string) => void;
  // A briefing or drafts the agent made on its own: opened as a conversation (`id` keeps it to one).
  openFromAgent: (id: string, title: string, reply: { text: string; sources: AgentSource[]; actions: PendingAction[] }) => void;
};

const ChatContext = createContext<Chat | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const { t, lang } = useT();
  const { services, setUsage, refreshUsage, google, apps, connect, connectApp, connectionLimit } = useWorkspace();
  const { demo, session } = useAuth();
  const userId = session?.user.id ?? null;
  // Demo mode (no Supabase project) shows sample conversations; real accounts start empty.
  const [conversations, setConversations] = useState<Conversation[]>(() => (demo ? seed(t) : []));
  const [loaded, setLoaded] = useState(demo);
  const [currentId, setCurrentId] = useState<string | null>(null);
  // The open conversation is remembered per account, so home shows it again after a restart.
  // '' means the user chose New chat.
  const currentKey = `duroma.chat.current.${userId ?? 'local'}`;
  const select = (id: string | null) => {
    setCurrentId(id);
    if (userId) AsyncStorage.setItem(currentKey, id ?? '').catch(() => {});
  };
  const [thinking, setThinking] = useState(false);
  const [progress, setProgress] = useState<(AgentProgress & { conversation: string }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Load the signed-in user's history; clear it on sign-out.
  useEffect(() => {
    if (demo || !supabase) return;
    setCurrentId(null);
    setConversations([]);
    if (!userId) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    let cancelled = false;
    Promise.all([
      supabase
        .from('conversations')
        .select('id, title, updated_at, messages(*)')
        .order('updated_at', { ascending: false })
        .order('created_at', { referencedTable: 'messages', ascending: true })
        .limit(LOAD_LIMIT),
      AsyncStorage.getItem(currentKey).catch(() => null),
    ]).then(([{ data, error }, remembered]) => {
      if (cancelled) return;
      if (error) console.warn('history not loaded', error.message);
      const list = ((data ?? []) as ConversationRow[]).map(fromRow);
      setConversations(list);
      // Reopen the conversation the user was in; with nothing remembered, the latest one.
      if (remembered !== '') {
        setCurrentId(list.find((c) => c.id === remembered)?.id ?? list[0]?.id ?? null);
      }
      setLoaded(true);
      // Saved pictures are private: get links to show (and send) them.
      const paths = list.flatMap((c) => c.messages.flatMap((m) => (m.images ?? []).map((img) => img.path!)));
      signImages(paths).then((links) => {
        if (cancelled || Object.keys(links).length === 0) return;
        const fill = (m: Message) =>
          m.images ? { ...m, images: m.images.map((img) => (img.path && !img.uri && links[img.path] ? { ...img, uri: links[img.path] } : img)) } : m;
        setConversations((all) => all.map((c) => ({ ...c, messages: c.messages.map(fill) })));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [demo, userId]);

  // Save to the account. Failures are logged; the conversation stays on screen either way.
  const save = (what: string, op: PromiseLike<{ error: { message: string } | null }>) => {
    Promise.resolve(op).then(({ error }) => {
      if (error) console.warn(`${what} not saved`, error.message);
    });
  };
  const persist = !demo && !!supabase && !!userId;
  // A conversation's row must exist before its messages are saved (the security check looks it up),
  // so saves for a new conversation wait on its insert.
  const created = useRef(new Map<string, PromiseLike<unknown>>());

  // Sample conversations follow the language setting; anything the user typed stays as is.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!demo) return;
    setConversations((list) =>
      list.map((c) =>
        isSeed(c.id) ? { ...c, title: t.seed[c.id].title, messages: [...seedOpening(c.id, t), ...c.messages.slice(2)] } : c,
      ),
    );
  }, [t]);

  const append = (id: string, message: Message) => {
    setConversations((list) => {
      const target = list.find((c) => c.id === id);
      if (!target) return list;
      const updated = { ...target, updatedAt: message.at, messages: [...target.messages, message] };
      return [updated, ...list.filter((c) => c.id !== id)];
    });
    if (persist && supabase) {
      const db = supabase;
      const at = new Date(message.at).toISOString();
      const after = created.current.get(id) ?? Promise.resolve();
      // Pictures are uploaded first; the row keeps their paths.
      const uploaded = message.images?.length ? uploadImages(userId!, message.id, message.images) : Promise.resolve(null);
      Promise.all([after, uploaded]).then(([, paths]) => {
        save(
          'message',
          db.from('messages').insert({
            id: message.id,
            conversation_id: id,
            role: message.from === 'me' ? 'user' : 'agent',
            text: message.text,
            sources: message.sources ?? null,
            connect: message.connect ?? null,
            // Only sent when there are actions, so chat keeps saving before the actions migration is run.
            ...(message.actions ? { actions: message.actions } : {}),
            ...(paths?.length ? { images: paths } : {}),
            failed: !!message.failed,
            created_at: at,
          }),
        );
        save('conversation', db.from('conversations').update({ updated_at: at }).eq('id', id));
      });
    }
  };

  const send = (raw: string, images?: ChatImage[]) => ask(currentId, raw, images);
  const sendNew = (raw: string) => ask(null, raw);

  const openFromAgent: Chat['openFromAgent'] = (id, title, reply) => {
    if (conversations.some((c) => c.id === id)) return select(id);
    setConversations((list) => [{ id, title, updatedAt: Date.now(), messages: [] }, ...list]);
    select(id);
    if (persist && supabase) {
      created.current.set(
        id,
        supabase
          .from('conversations')
          .insert({ id, title })
          .then(({ error }) => {
            if (error) console.warn('conversation not saved', error.message);
          }),
      );
    }
    append(id, {
      id: nextId(),
      from: 'agent',
      text: reply.text,
      ...(reply.sources.length > 0 ? { sources: reply.sources } : {}),
      ...(reply.actions.length > 0 ? { actions: reply.actions.map((a) => ({ ...a, status: 'pending' as const })) } : {}),
      at: Date.now(),
    });
  };

  // Sends `raw` (and any pictures) as the user's message in conversation `into` (a new one when null)
  // and gets the answer.
  const ask = (into: string | null, raw: string, images: ChatImage[] = []) => {
    const text = raw.trim();
    if ((!text && images.length === 0) || thinking) return;

    let id = into;
    if (!id) {
      id = nextId();
      const title = !text ? t.chat.imageTitle : text.length > 40 ? `${text.slice(0, 40)}…` : text;
      setConversations((list) => [{ id: id!, title, updatedAt: Date.now(), messages: [] }, ...list]);
      select(id);
      if (persist && supabase) {
        created.current.set(
          id,
          supabase
            .from('conversations')
            .insert({ id, title })
            .then(({ error }) => {
              if (error) console.warn('conversation not saved', error.message);
            }),
        );
      }
    }
    const target = id;
    append(target, { id: nextId(), from: 'me', text, ...(images.length > 0 ? { images } : {}), at: Date.now() });
    setThinking(true);

    if (!AGENT_URL) {
      timer.current = setTimeout(() => {
        append(target, { id: nextId(), from: 'agent', text: cannedReply(text, t), at: Date.now() });
        setThinking(false);
      }, 900);
      return;
    }

    const earlier = conversations.find((c) => c.id === target)?.messages ?? [];
    const history = [...earlier.filter((m) => !m.failed), { from: 'me' as const, text, images }].map((m) => {
      const pics = (m.images ?? []).map((img) => img.uri).filter(Boolean);
      return {
        role: m.from === 'me' ? ('user' as const) : ('agent' as const),
        // A picture whose link didn't load is still mentioned, so the turn is never empty.
        text: m.text || (pics.length === 0 && m.images?.length ? '[image]' : ''),
        ...(pics.length > 0 ? { images: pics } : {}),
      };
    });
    const serviceList = services.map((s) => ({ id: s.id, name: s.name, connected: s.connected }));

    setProgress(null);
    askAgent(history, lang, serviceList, { research: true, mail: true, schedule: true }, (p) =>
      setProgress({ ...p, conversation: target }),
    )
      .then((answer) => {
        if (answer.usage) setUsage(answer.usage);
        openAfterAnswer(answer.actions.filter((a) => a.kind === 'open_app'));
        append(target, {
          id: nextId(),
          from: 'agent',
          text: answer.text,
          sources: answer.sources.length > 0 ? answer.sources : undefined,
          connect: answer.connect.length > 0 ? answer.connect : undefined,
          actions: answer.actions.length > 0 ? answer.actions : undefined,
          at: Date.now(),
        });
      })
      .catch((e) => {
        const code = e instanceof AgentError ? e.code : 'failed';
        if (code === 'daily_limit') refreshUsage();
        append(target, { id: nextId(), from: 'agent', text: t.chat.errors[code], failed: true, at: Date.now() });
      })
      .finally(() => {
        setThinking(false);
        setProgress(null);
      });
  };

  const current = conversations.find((c) => c.id === currentId) ?? null;

  // `base` is the message as the caller saw it; the update is applied to it for saving.
  const setStatus = (base: Message, actionId: string, status: PendingAction['status'], link?: string) => {
    const change = (a: PendingAction) => (a.id === actionId ? { ...a, status, ...(link ? { link } : {}) } : a);
    const actions = (base.actions ?? []).map(change);
    setConversations((list) =>
      list.map((c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === base.id && m.actions ? { ...m, actions: m.actions.map(change) } : m,
        ),
      })),
    );
    if (persist && supabase) save('message', supabase.from('messages').update({ actions }).eq('id', base.id));
  };

  // How each card went, for the agent; kept until the note is sent.
  const outcomes = useRef(new Map<string, string>());

  const label = (a: PendingAction) =>
    a.kind === 'open_app'
      ? appName(a, lang)
      : a.kind === 'app_action'
      ? `${a.toolkitName} · ${a.title}`
      : a.kind === 'send_email'
        ? t.chat.action.emailTitle
        : a.kind === 'create_doc'
          ? t.chat.action.docTitle
          : t.chat.action.eventTitle;

  const decide = async (messageId: string, actionId: string, approve: boolean) => {
    const conversation = conversations.find((c) => c.messages.some((m) => m.id === messageId));
    const message = conversation?.messages.find((m) => m.id === messageId);
    const action = message?.actions?.find((a) => a.id === actionId);
    if (!conversation || !message || !action || (action.status && action.status !== 'pending' && action.status !== 'failed')) return;

    let status: PendingAction['status'] = 'cancelled';
    if (approve) {
      try {
        const res = await runApproved(action);
        status = res.ok ? 'done' : 'failed';
        setStatus(message, actionId, status, res.ok ? res.link : undefined);
        outcomes.current.set(
          actionId,
          res.ok
            ? `done${res.link ? ` (${res.link})` : ''}${res.summary ? `. Result: ${res.summary}` : ''}`
            : `failed${res.detail ? `: ${res.detail}` : ''}`,
        );
      } catch {
        status = 'failed';
        setStatus(message, actionId, 'failed');
        outcomes.current.set(actionId, 'failed: the app could not reach the server');
      }
    } else {
      setStatus(message, actionId, 'cancelled');
      outcomes.current.set(actionId, 'cancelled by the user');
    }

    // Wait until every card in the message is decided, then report them all at once. If the user
    // only cancelled, the agent stays quiet.
    const after = (message.actions ?? []).filter((a) => a.kind !== 'open_app').map((a) => (a.id === actionId ? { ...a, status } : a));
    if (after.some((a) => !a.status || a.status === 'pending')) return;
    if (!after.some((a) => a.status === 'done' || a.status === 'failed')) return;
    const mark = (a: PendingAction) => (a.status === 'done' ? '✓' : a.status === 'failed' ? '✕' : '–');
    const line = after.map((a) => `${mark(a)} ${label(a)}`).join(', ');
    const detail = after.map((a) => `- ${label(a)}: ${outcomes.current.get(a.id) ?? a.status}`).join('\n');
    after.forEach((a) => outcomes.current.delete(a.id));
    ask(conversation.id, `${NOTE}${line}\n${detail}\nContinue with my request.`);
  };

  // Tells the agent the service is connected so it picks the request up again.
  const resumeAfter = (conversation: string, name: string) =>
    ask(conversation, `${NOTE}✓ ${t.chat.connectedNote(name)}\nI connected ${name}. Continue with my request.`);

  const connectedFor = (name: string) => {
    if (currentId) resumeAfter(currentId, name);
  };

  const connectFor = async (service: string, name: string) => {
    const conversation = currentId;
    if (!conversation) return;
    const slug = service.startsWith('app:') ? service.slice(4) : null;
    // On the web the page leaves now and comes back later: the effect below picks it up.
    storage()?.setItem(RESUME_KEY, JSON.stringify({ conversation, service, name, at: Date.now() } satisfies Resume));
    const result = await (slug ? connectApp(slug) : connect(service)).catch(() => 'error' as const);
    if (result === null) return;
    clearResume();
    if (result === 'error' || result === 'unsupported') {
      const text = result === 'unsupported' ? t.connections.appResult.unsupported(name) : t.chat.connectFailed(name);
      append(conversation, { id: nextId(), from: 'agent', text, failed: true, at: Date.now() });
    }
    if (result === 'connected') resumeAfter(conversation, name);
    // Shown in the chat as a notice (not sent to the agent): the free plan's connections are all in use.
    if (result === 'limit') {
      append(conversation, { id: nextId(), from: 'agent', text: t.connections.limitReached(connectionLimit), failed: true, at: Date.now() });
    }
  };

  // Back from a connect page on the web: once the connection shows up, resume that conversation.
  useEffect(() => {
    if (!loaded || thinking) return;
    const r = pendingResume();
    if (!r) return;
    const slug = r.service.startsWith('app:') ? r.service.slice(4) : null;
    const known = slug ? apps !== null : google !== null;
    if (!known) return;
    const connected = slug ? !!apps?.connected.some((a) => a.slug === slug) : !!services.find((s) => s.id === r.service)?.connected;
    if (!connected || !conversations.some((c) => c.id === r.conversation)) return;
    clearResume();
    select(r.conversation);
    resumeAfter(r.conversation, r.name);
  }, [loaded, thinking, apps, google, services, conversations]);

  return (
    <ChatContext.Provider
      value={{
        loaded,
        conversations,
        current,
        thinking,
        live: thinking && progress && progress.conversation === currentId ? progress : null,
        send,
        sendNew,
        open: select,
        startNew: () => select(null),
        decide,
        connectFor,
        connectedFor,
        openFromAgent,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}

export function timeAgo(ts: number, t: Strings) {
  const diff = Date.now() - ts;
  if (diff < minute) return t.time.now;
  if (diff < hour) return t.time.minutes(Math.floor(diff / minute));
  if (diff < day) return t.time.hours(Math.floor(diff / hour));
  return t.time.days(Math.floor(diff / day));
}
