import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';

export type Message = { id: string; from: 'me' | 'agent'; text: string };
export type Conversation = { id: string; title: string; updatedAt: number; messages: Message[] };

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

let seq = 0;
const nextId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

function seed(): Conversation[] {
  const now = Date.now();
  const convo = (id: string, title: string, ago: number, pairs: [string, string][]): Conversation => ({
    id,
    title,
    updatedAt: now - ago,
    messages: pairs.flatMap(([me, agent], i) => [
      { id: `${id}-${i}a`, from: 'me' as const, text: me },
      { id: `${id}-${i}b`, from: 'agent' as const, text: agent },
    ]),
  });

  return [
    convo('inbox', 'Summarize my inbox', 25 * minute, [
      ['Summarize my inbox from this morning', 'You have 14 new emails. 3 need a reply today: the design review, the invoice from Studio K, and a meeting change from Mina.'],
    ]),
    convo('trip', 'Plan a weekend in Busan', 3 * hour, [
      ['Plan a weekend in Busan for two', 'Here is a 2-day plan: Saturday at Haeundae and Dongbaek Island, Sunday at Gamcheon Culture Village and Jagalchi Market.'],
    ]),
    convo('pr', 'Review the onboarding PR', 1 * day + 2 * hour, [
      ['Review the onboarding pull request', 'I left 4 comments. The main one: the birthday step accepts dates in the future.'],
    ]),
    convo('week', 'What is on my calendar this week?', 3 * day, [
      ['What is on my calendar this week?', 'You have 6 events. Thursday is the busiest, with three meetings back to back from 1 PM.'],
    ]),
  ];
}

// Placeholder agent until a model backend is wired in.
function reply(text: string) {
  const t = text.toLowerCase();
  if (/mail|inbox|email/.test(t)) return 'I checked your inbox. 2 messages look urgent; want me to draft replies?';
  if (/calendar|meeting|schedule/.test(t)) return 'Your next meeting is at 2 PM. I can move it or add prep notes.';
  if (/summar/.test(t)) return 'Sure. Paste the text or a link and I will summarize it in a few lines.';
  return 'Got it. I will work on that and let you know when it is done.';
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
  const [conversations, setConversations] = useState(seed);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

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
    timer.current = setTimeout(() => {
      append(target, { id: nextId(), from: 'agent', text: reply(text) });
      setThinking(false);
    }, 900);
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

export function timeAgo(ts: number) {
  const diff = Date.now() - ts;
  if (diff < minute) return 'now';
  if (diff < hour) return `${Math.floor(diff / minute)}m`;
  if (diff < day) return `${Math.floor(diff / hour)}h`;
  return `${Math.floor(diff / day)}d`;
}
