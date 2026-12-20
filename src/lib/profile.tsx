import { createContext, ReactNode, useContext, useState } from 'react';

export type Purpose = 'personal' | 'education' | 'work' | 'creative';

type Profile = {
  email: string;
  birthday: { month: string; day: string; year: string };
  nickname: string;
  photoUri: string | null;
  purpose: Purpose;
};

const initial: Profile = {
  email: '',
  birthday: { month: '', day: '', year: '' },
  nickname: 'duroma_User_0523',
  photoUri: null,
  purpose: 'personal',
};

const ProfileContext = createContext<{
  profile: Profile;
  update: (patch: Partial<Profile>) => void;
} | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState(initial);
  const update = (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch }));

  return <ProfileContext.Provider value={{ profile, update }}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
