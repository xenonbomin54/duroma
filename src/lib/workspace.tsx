import { createContext, ReactNode, useContext, useState } from 'react';
import type { Strings } from '@/lib/i18n';

// Agents and connected services. Sample data until the agent backend exists;
// kept in a provider so toggles survive switching tabs.
// Agent names and service descriptions live in i18n, keyed by id.

export type Agent = { id: keyof Strings['agents']; running: boolean };
export type Service = { id: keyof Strings['connections']['details']; name: string; connected: boolean };

const initialAgents: Agent[] = [
  { id: 'research', running: true },
  { id: 'mail', running: true },
  { id: 'schedule', running: false },
  { id: 'review', running: true },
];

const initialServices: Service[] = [
  { id: 'gmail', name: 'Gmail', connected: true },
  { id: 'calendar', name: 'Google Calendar', connected: true },
  { id: 'drive', name: 'Google Drive', connected: false },
  { id: 'slack', name: 'Slack', connected: false },
  { id: 'notion', name: 'Notion', connected: false },
  { id: 'github', name: 'GitHub', connected: true },
];

type Workspace = {
  agents: Agent[];
  services: Service[];
  toggleAgent: (id: string) => void;
  toggleService: (id: string) => void;
};

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [agents, setAgents] = useState(initialAgents);
  const [services, setServices] = useState(initialServices);

  const toggleAgent = (id: string) =>
    setAgents((list) => list.map((a) => (a.id === id ? { ...a, running: !a.running } : a)));
  const toggleService = (id: string) =>
    setServices((list) => list.map((s) => (s.id === id ? { ...s, connected: !s.connected } : s)));

  return (
    <WorkspaceContext.Provider value={{ agents, services, toggleAgent, toggleService }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
