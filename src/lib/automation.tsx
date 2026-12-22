import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  AutomationItem,
  AutomationState,
  deleteAutomationItem,
  fetchAutomation,
  markAutomationOpened,
  runAutomationNow,
  saveAutomation,
} from '@/lib/agent';
import { useAuth } from '@/lib/auth';
import { useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';

// The daily briefing and reply drafts the agent makes on its own, shared by the dashboard, the
// empty chat (today's briefing) and the tab bar (a dot for unread results).

export type Kind = 'briefing' | 'drafts';
export type RunNotice = 'limit' | 'empty' | 'busy' | 'failed' | null;

export const DEFAULT_HOUR = 9;

export const zone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'Asia/Seoul';
  }
};

type Automation = {
  state: AutomationState | null;
  hour: number;
  unread: number;
  // The newest briefing, if any.
  briefing: AutomationItem | null;
  running: Kind | null;
  notice: RunNotice;
  refresh: () => Promise<void>;
  set: (change: { briefing?: boolean; drafts?: boolean; hour?: number }) => Promise<void>;
  runNow: (kind: Kind) => Promise<void>;
  // Opens a result as a conversation (and marks it read).
  open: (id: string) => void;
  remove: (id: string) => Promise<void>;
};

const AutomationContext = createContext<Automation | null>(null);

export function AutomationProvider({ children }: { children: ReactNode }) {
  const { lang } = useT();
  const { session, demo } = useAuth();
  const { openFromAgent } = useChat();
  const [state, setState] = useState<AutomationState | null>(null);
  const [running, setRunning] = useState<Kind | null>(null);
  const [notice, setNotice] = useState<RunNotice>(null);
  const userId = session?.user.id ?? null;

  const refresh = useCallback(async () => {
    const next = await fetchAutomation();
    if (next) setState(next);
  }, []);

  useEffect(() => {
    setState(null);
    if (userId || demo) refresh();
  }, [userId, demo, refresh]);

  const set: Automation['set'] = async (change) => {
    if (!state) return;
    const before = state.settings;
    setState({ ...state, settings: { ...before, ...change } });
    // Saved with the language and time zone in use now, so the briefing comes at the right hour.
    const saved = await saveAutomation({ ...change, lang, timeZone: zone() });
    setState((old) => (old ? { ...old, settings: saved ?? before } : old));
  };

  const runNow = async (kind: Kind) => {
    if (running) return;
    setRunning(kind);
    setNotice(null);
    await saveAutomation({ lang, timeZone: zone() });
    const { result, items } = await runAutomationNow(kind);
    setRunning(null);
    if (items) setState((old) => (old ? { ...old, items } : old));
    if (result !== 'ok') setNotice(result);
    // A fresh briefing opens right away.
    else if (items?.[0]) open(items[0].id, items);
  };

  const open = (id: string, list = state?.items ?? []) => {
    const item = list.find((i) => i.id === id);
    if (!item) return;
    if (!item.opened) {
      markAutomationOpened(id);
      setState((old) => (old ? { ...old, items: old.items.map((i) => (i.id === id ? { ...i, opened: true } : i)) } : old));
    }
    openFromAgent(item.id, item.title, item);
  };

  const remove = async (id: string) => {
    if (await deleteAutomationItem(id)) setState((old) => (old ? { ...old, items: old.items.filter((i) => i.id !== id) } : old));
  };

  const items = state?.items ?? [];
  return (
    <AutomationContext.Provider
      value={{
        state,
        hour: state?.settings.hour ?? DEFAULT_HOUR,
        unread: items.filter((i) => !i.opened).length,
        briefing: items.find((i) => i.kind === 'briefing') ?? null,
        running,
        notice,
        refresh,
        set,
        runNow,
        open: (id) => open(id),
        remove,
      }}
    >
      {children}
    </AutomationContext.Provider>
  );
}

export function useAutomation() {
  const ctx = useContext(AutomationContext);
  if (!ctx) throw new Error('useAutomation must be used inside AutomationProvider');
  return ctx;
}

// Plain text from the start of a Markdown answer, for a preview.
export function preview(text: string, max = 140) {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    // Headings repeat the title ("Briefing · Dec 21"); the content starts under them.
    .replace(/^#+.*$/gm, ' ')
    .replace(/^\s*[-*]\s+/gm, '· ')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}
