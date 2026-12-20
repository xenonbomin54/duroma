import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import type { Strings } from '@/lib/i18n';

// Agents and connected services, kept in a provider so toggles survive switching tabs.
// Signed-in users keep their choices in the account (user_metadata.workspace).
// "Connected" is the user's choice for now: no service is actually linked (OAuth) yet.
// Agent names and service descriptions live in i18n, keyed by id.

export type Agent = { id: keyof Strings['agents']; running: boolean };
export type Service = { id: keyof Strings['connections']['details']; name: string; connected: boolean };

const allAgents: Agent['id'][] = ['research', 'mail', 'schedule', 'review'];
const allServices: Pick<Service, 'id' | 'name'>[] = [
  { id: 'gmail', name: 'Gmail' },
  { id: 'calendar', name: 'Google Calendar' },
  { id: 'drive', name: 'Google Drive' },
  { id: 'slack', name: 'Slack' },
  { id: 'notion', name: 'Notion' },
  { id: 'github', name: 'GitHub' },
];

// Demo mode shows a filled-in sample; a new account starts with every agent on and nothing connected.
const demoConnected: Service['id'][] = ['gmail', 'calendar', 'github'];
const demoPaused: Agent['id'][] = ['schedule'];

type Stored = { agents?: Record<string, boolean>; services?: Record<string, boolean> };

function build(stored: Stored, demo: boolean) {
  return {
    agents: allAgents.map((id) => ({
      id,
      running: stored.agents?.[id] ?? (demo ? !demoPaused.includes(id) : true),
    })),
    services: allServices.map((s) => ({
      ...s,
      connected: stored.services?.[s.id] ?? (demo ? demoConnected.includes(s.id) : false),
    })),
  };
}

const toStored = (agents: Agent[], services: Service[]): Stored => ({
  agents: Object.fromEntries(agents.map((a) => [a.id, a.running])),
  services: Object.fromEntries(services.map((s) => [s.id, s.connected])),
});

type Workspace = {
  agents: Agent[];
  services: Service[];
  toggleAgent: (id: string) => void;
  toggleService: (id: string) => void;
};

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { demo, session, saveProfile } = useAuth();
  const [state, setState] = useState(() => build({}, demo));
  const userId = session?.user.id;
  const saved = useRef('');

  // Load the account's choices on sign-in; back to defaults on sign-out.
  useEffect(() => {
    const stored = (session?.user.user_metadata?.workspace ?? {}) as Stored;
    const next = build(stored, demo);
    saved.current = JSON.stringify(toStored(next.agents, next.services));
    setState(next);
    // Only on a change of user, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, demo]);

  // Save toggles to the account, debounced.
  useEffect(() => {
    if (!userId) return;
    const stored = toStored(state.agents, state.services);
    const data = JSON.stringify(stored);
    if (data === saved.current) return;
    const timer = setTimeout(() => {
      saved.current = data;
      saveProfile({ workspace: stored });
    }, 800);
    return () => clearTimeout(timer);
  }, [state, userId, saveProfile]);

  const toggleAgent = (id: string) =>
    setState((s) => ({ ...s, agents: s.agents.map((a) => (a.id === id ? { ...a, running: !a.running } : a)) }));
  const toggleService = (id: string) =>
    setState((s) => ({ ...s, services: s.services.map((x) => (x.id === id ? { ...x, connected: !x.connected } : x)) }));

  return (
    <WorkspaceContext.Provider value={{ agents: state.agents, services: state.services, toggleAgent, toggleService }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
