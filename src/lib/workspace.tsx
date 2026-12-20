import { createContext, ReactNode, useContext, useState } from 'react';

// Agents and connected services. Sample data until the agent backend exists;
// kept in a provider so toggles survive switching tabs.

export type Agent = { id: string; name: string; task: string; running: boolean };
export type Service = { id: string; name: string; detail: string; connected: boolean };

const initialAgents: Agent[] = [
  { id: 'research', name: 'Research Agent', task: 'Summarizing 12 articles', running: true },
  { id: 'mail', name: 'Email Assistant', task: 'Drafting 3 replies', running: true },
  { id: 'schedule', name: 'Schedule Planner', task: 'Next run at 9:00', running: false },
  { id: 'review', name: 'Code Reviewer', task: 'Reviewing pull request', running: true },
];

const initialServices: Service[] = [
  { id: 'gmail', name: 'Gmail', detail: 'Read and draft emails', connected: true },
  { id: 'calendar', name: 'Google Calendar', detail: 'See and plan events', connected: true },
  { id: 'drive', name: 'Google Drive', detail: 'Search your files', connected: false },
  { id: 'slack', name: 'Slack', detail: 'Read channels and send messages', connected: false },
  { id: 'notion', name: 'Notion', detail: 'Read and write pages', connected: false },
  { id: 'github', name: 'GitHub', detail: 'Review pull requests', connected: true },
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
