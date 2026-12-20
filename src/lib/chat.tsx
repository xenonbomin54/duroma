import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { AGENT_URL, AgentError, AgentSource, askAgent, ConnectRequest } from '@/lib/agent';
import { Strings, useT } from '@/lib/i18n';
import { useWorkspace } from '@/lib/workspace';

// `failed` marks a reply that is an error notice, not something the agent said.
// `sources` are web pages the agent searched; `connect` are services it asked the user to connect.
export type Message = {
  id: string;
  from: 'me' | 'agent';
  text: string;
  failed?: boolean;
  sources?: AgentSource[];
  connect?: ConnectRequest[];
};
export type Conversation = { id: string; title: string; updatedAt: number; messages: Message[] };

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

let seq = 0;
const nextId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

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
  return [
    { id: `${id}-a`, from: 'me', text: t.seed[id].me },
    { id: `${id}-b`, from: 'agent', text: t.seed[id].agent },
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

type Chat = {
  conversations: Conversation[];
  current: Conversation | null;
  thinking: boolean;
  send: (text: string) => void;
  open: (id: string) => void;
  startNew: () => void;
};

const ChatContext = createContext<Chat | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const { t, lang } = useT();
  const { services } = useWorkspace();
  const [conversations, setConversations] = useState(() => seed(t));
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Sample conversations follow the language setting; anything the user typed stays as is.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setConversations((list) =>
      list.map((c) =>
        isSeed(c.id) ? { ...c, title: t.seed[c.id].title, messages: [...seedOpening(c.id, t), ...c.messages.slice(2)] } : c,
      ),
    );
  }, [t]);

  const append = (id: string, message: Message) =>
    setConversations((list) => {
      const target = list.find((c) => c.id === id);
      if (!target) return list;
      const updated = { ...target, updatedAt: Date.now(), messages: [...target.messages, message] };
      return [updated, ...list.filter((c) => c.id !== id)];
    });

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || thinking) return;

    let id = currentId;
    if (!id) {
      id = nextId();
      const title = text.length > 40 ? `${text.slice(0, 40)}…` : text;
      setConversations((list) => [{ id: id!, title, updatedAt: Date.now(), messages: [] }, ...list]);
      setCurrentId(id);
    }
    const target = id;
    append(target, { id: nextId(), from: 'me', text });
    setThinking(true);

    if (!AGENT_URL) {
      timer.current = setTimeout(() => {
        append(target, { id: nextId(), from: 'agent', text: cannedReply(text, t) });
        setThinking(false);
      }, 900);
      return;
    }

    const earlier = conversations.find((c) => c.id === target)?.messages ?? [];
    const history = [...earlier.filter((m) => !m.failed), { from: 'me' as const, text }].map((m) => ({
      role: m.from === 'me' ? ('user' as const) : ('agent' as const),
      text: m.text,
    }));
    const serviceList = services.map((s) => ({ id: s.id, name: s.name, connected: s.connected }));

    askAgent(history, lang, serviceList)
      .then((answer) =>
        append(target, {
          id: nextId(),
          from: 'agent',
          text: answer.text,
          sources: answer.sources.length > 0 ? answer.sources : undefined,
          connect: answer.connect.length > 0 ? answer.connect : undefined,
        }),
      )
      .catch((e) => {
        const code = e instanceof AgentError ? e.code : 'failed';
        append(target, { id: nextId(), from: 'agent', text: t.chat.errors[code], failed: true });
      })
      .finally(() => setThinking(false));
  };

  const current = conversations.find((c) => c.id === currentId) ?? null;

  return (
    <ChatContext.Provider
      value={{
        conversations,
        current,
        thinking,
        send,
        open: setCurrentId,
        startNew: () => setCurrentId(null),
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
