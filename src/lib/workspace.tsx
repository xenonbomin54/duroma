import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppToolkit,
  connectNaverMail,
  disconnectApp as disconnectAppApi,
  disconnectGoogle,
  disconnectNaverMail,
  fetchAppConnections,
  fetchConnections,
  fetchUsage,
  GoogleStatus,
  NaverStatus,
  Usage,
} from '@/lib/agent';
import { AppResult, connectApp as openAppConnect } from '@/lib/apps';
import { useAuth } from '@/lib/auth';
import { connectGoogle, GoogleResult } from '@/lib/google';
import type { Strings } from '@/lib/i18n';

// Agents and connected services, kept in a provider so toggles survive switching tabs.
// Signed-in users keep their choices in the account (user_metadata.workspace).
// Gmail and Google Calendar are really linked (Google OAuth through the agent Worker): their state
// comes from the Worker. The other services are still only the user's choice (no OAuth yet).
// Slack, Notion, GitHub and any other app connect through Composio (via the Worker) when it is set up.
// Agent names and service descriptions live in i18n, keyed by id.

export type Agent = { id: keyof Strings['agents']; running: boolean };
export type Service = { id: keyof Strings['connections']['details']; name: string; connected: boolean };

const allAgents: Agent['id'][] = ['research', 'mail', 'schedule', 'review'];
// Services backed by the Google connection.
export const googleServices: Service['id'][] = ['gmail', 'calendar', 'drive', 'contacts'];
// Agents that need the Google connection to be set up on the Worker.
const googleAgents: Agent['id'][] = ['mail', 'schedule'];
// Services in the list that are apps through Composio (service id -> toolkit slug).
export const appServices: Partial<Record<Service['id'], string>> = { slack: 'slack', notion: 'notion', github: 'github' };
const allServices: Pick<Service, 'id' | 'name'>[] = [
  { id: 'gmail', name: 'Gmail' },
  { id: 'calendar', name: 'Google Calendar' },
  { id: 'drive', name: 'Google Drive' },
  { id: 'contacts', name: 'Google Contacts' },
  { id: 'naver', name: 'Naver Mail' },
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
  // Today's web searches; null until known.
  usage: Usage | null;
  setUsage: (u: Usage) => void;
  refreshUsage: () => void;
  // Google account linked to the agent (null until known or without accounts).
  google: GoogleStatus | null;
  // Naver Mail (IMAP); connected with an ID and password form, not a sign-in page.
  naver: NaverStatus | null;
  connectNaver: (user: string, password: string) => Promise<'connected' | 'login' | 'limit' | 'failed'>;
  // Connections in use (the Google account counts as one, each app as one) and the plan's limit
  // (null: no limit, or not known yet).
  connectionCount: number;
  connectionLimit: number | null;
  refreshConnections: () => Promise<void>;
  // Other apps through Composio: whether the Worker offers them, and the ones connected.
  apps: { available: boolean; connected: AppToolkit[] } | null;
  connectApp: (toolkit: string) => Promise<AppResult | null>;
  disconnectApp: (toolkit: string) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
  // Connects a service: Google's consent page for Gmail / Calendar, a plain switch for the rest.
  // Resolves to the Google result, or null when there is nothing to report (or the page is leaving).
  connect: (id: string) => Promise<GoogleResult | AppResult | null>;
  // Whether an agent works today; the rest show as "coming soon".
  available: (id: Agent['id']) => boolean;
  toggleAgent: (id: string) => void;
  toggleService: (id: string) => void;
};

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { demo, session, saveProfile } = useAuth();
  const [state, setState] = useState(() => build({}, demo));
  const userId = session?.user.id;
  const saved = useRef('');
  const [usage, setUsage] = useState<Usage | null>(null);
  const refreshUsage = useCallback(() => {
    fetchUsage().then((u) => u && setUsage(u));
  }, []);
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [naver, setNaver] = useState<NaverStatus | null>(null);
  const [apps, setApps] = useState<{ available: boolean; connected: AppToolkit[] } | null>(null);
  const [connectionLimit, setConnectionLimit] = useState<number | null>(null);
  const refreshConnections = useCallback(async () => {
    if (demo) return;
    const [g, a] = await Promise.all([fetchConnections(), fetchAppConnections()]);
    if (g) {
      setGoogle(g.google);
      setNaver(g.naver);
      setConnectionLimit(g.connectionLimit);
    }
    if (a) setApps({ available: a.available, connected: a.connected ?? [] });
  }, [demo]);

  // Load the account's choices on sign-in; back to defaults on sign-out.
  useEffect(() => {
    const stored = (session?.user.user_metadata?.workspace ?? {}) as Stored;
    const next = build(stored, demo);
    saved.current = JSON.stringify(toStored(next.agents, next.services));
    setState(next);
    setUsage(null);
    setGoogle(null);
    setNaver(null);
    setApps(null);
    setConnectionLimit(null);
    if (userId || demo) refreshUsage();
    if (userId) refreshConnections();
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

  // Google-backed services follow the real connection once the Worker reports it.
  const linked = !!google?.available;
  const appsOn = !!apps?.available;
  const appConnected = (slug: string) => !!apps?.connected.some((a) => a.slug === slug);
  const services = state.services.map((s) => {
    if (linked && googleServices.includes(s.id)) {
      return { ...s, connected: google!.connected && (google!.services ?? ['gmail', 'calendar']).includes(s.id) };
    }
    if (s.id === 'naver' && naver?.available) return { ...s, connected: naver.connected };
    const slug = appServices[s.id];
    return appsOn && slug ? { ...s, connected: appConnected(slug) } : s;
  });

  const connectionCount = (google?.connected ? 1 : 0) + (naver?.connected ? 1 : 0) + (apps?.connected.length ?? 0);
  // Checked here first so the user hears it at once; the Worker checks it too.
  const full = connectionLimit !== null && connectionCount >= connectionLimit;

  const connectApp = async (toolkit: string): Promise<AppResult | null> => {
    if (full && !appConnected(toolkit)) return 'limit';
    const result = await openAppConnect(toolkit);
    if (result === 'connected') await refreshConnections();
    return result;
  };
  const disconnectApp = async (toolkit: string) => {
    await disconnectAppApi(toolkit);
    setApps((a) => (a ? { ...a, connected: a.connected.filter((x) => x.slug !== toolkit) } : a));
  };

  const connectNaver = async (user: string, password: string) => {
    if (full && !naver?.connected) return 'limit' as const;
    const result = await connectNaverMail(user, password);
    if (result === 'connected') await refreshConnections();
    return result;
  };

  const disconnect = async (id: string) => {
    if (id === 'naver' && naver?.available) {
      await disconnectNaverMail();
      setNaver((n) => (n ? { ...n, connected: false, email: null } : n));
      return;
    }
    const slug = appServices[id as Service['id']];
    if (appsOn && slug) return disconnectApp(slug);
    if (linked && googleServices.includes(id as Service['id'])) {
      await disconnectGoogle();
      setGoogle((g) => (g ? { ...g, connected: false, email: null } : g));
    } else toggleService(id);
  };

  const connect = async (id: string): Promise<GoogleResult | AppResult | null> => {
    // Naver Mail connects through its own form (NaverConnect).
    if (id === 'naver' && naver?.available) return null;
    const slug = appServices[id as Service['id']];
    if (appsOn && slug) return connectApp(slug);
    if (!(linked && googleServices.includes(id as Service['id']))) {
      toggleService(id);
      return null;
    }
    // More Google services ride on the Google account already connected.
    if (full && !google?.connected) return 'limit';
    const result = await connectGoogle();
    if (result === 'connected') await refreshConnections();
    return result;
  };

  const available = (id: Agent['id']) => id === 'research' || (googleAgents.includes(id) && linked);

  return (
    <WorkspaceContext.Provider
      value={{
        agents: state.agents,
        services,
        usage,
        setUsage,
        refreshUsage,
        google,
        naver,
        connectNaver,
        connectionCount,
        connectionLimit,
        refreshConnections,
        apps,
        connectApp,
        disconnectApp,
        disconnect,
        connect,
        available,
        toggleAgent,
        toggleService,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
