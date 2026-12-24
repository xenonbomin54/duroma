import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import type { Birthday } from '@/lib/age';
import { useAuth } from '@/lib/auth';
import { isNewAccount } from '@/lib/signup';

export type Purpose = 'personal' | 'education' | 'work' | 'creative';

type Profile = {
  email: string;
  birthday: Birthday;
  nickname: string;
  photoUri: string | null;
  purpose: Purpose;
};

// Until the user picks one.
export const DEFAULT_NICKNAME = 'duroma_User_0523';

const initial: Profile = {
  email: '',
  birthday: { month: '', day: '', year: '' },
  nickname: DEFAULT_NICKNAME,
  photoUri: null,
  purpose: 'personal',
};

const ProfileContext = createContext<{
  profile: Profile;
  update: (patch: Partial<Profile>) => void;
} | null>(null);

const purposes: Purpose[] = ['personal', 'education', 'work', 'creative'];

// The part of the profile kept in the Supabase account (user_metadata). The photo stays on the device.
function synced(p: Profile) {
  return { nickname: p.nickname, birthday: p.birthday, purpose: p.purpose };
}

function fromMetadata(meta: Record<string, unknown>): Partial<Profile> {
  const out: Partial<Profile> = {};
  if (typeof meta.nickname === 'string' && meta.nickname) out.nickname = meta.nickname;
  if (purposes.includes(meta.purpose as Purpose)) out.purpose = meta.purpose as Purpose;
  const b = meta.birthday as Profile['birthday'] | undefined;
  if (b && typeof b === 'object' && typeof b.year === 'string') out.birthday = { month: b.month ?? '', day: b.day ?? '', year: b.year };
  return out;
}

const LOCAL_PHOTO = 'duroma.photo.local';

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { session, saveProfile } = useAuth();
  const [profile, setProfile] = useState(initial);
  const userId = session?.user.id;
  // The photo stays on this device (keyed by account), not in the account: too big for its metadata.
  const photoKey = userId ? `duroma.photo.${userId}` : LOCAL_PHOTO;
  const update = (patch: Partial<Profile>) => {
    setProfile((p) => ({ ...p, ...patch }));
    if ('photoUri' in patch) {
      (patch.photoUri ? AsyncStorage.setItem(photoKey, patch.photoUri) : AsyncStorage.removeItem(photoKey)).catch(() => {});
    }
  };

  useEffect(() => {
    let live = true;
    const load = async () => {
      const own = await AsyncStorage.getItem(photoKey);
      if (own || !isNewAccount(session?.user.email)) return own;
      // The photo picked while signing up, before there was an account to key it by.
      const picked = await AsyncStorage.getItem(LOCAL_PHOTO);
      if (picked) {
        await AsyncStorage.setItem(photoKey, picked);
        await AsyncStorage.removeItem(LOCAL_PHOTO);
      }
      return picked;
    };
    load()
      .then((uri) => live && setProfile((p) => ({ ...p, photoUri: uri })))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);
  // What the account already holds, so loading it doesn't trigger a save.
  const saved = useRef('');

  // Load the account's profile when someone signs in; reset when they sign out.
  useEffect(() => {
    if (!session) {
      saved.current = '';
      setProfile(initial);
      return;
    }
    const stored = fromMetadata(session.user.user_metadata ?? {});
    setProfile((p) => {
      const next = { ...p, email: session.user.email ?? p.email, ...stored };
      // An account with no profile yet (new sign-up) gets the one filled in on this device.
      saved.current = stored.nickname ? JSON.stringify(synced(next)) : '';
      return next;
    });
    // Only on a change of user, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Save edits to the account, debounced so typing a nickname doesn't send a request per key.
  useEffect(() => {
    if (!userId) return;
    const data = JSON.stringify(synced(profile));
    if (data === saved.current) return;
    const timer = setTimeout(() => {
      saved.current = data;
      saveProfile(synced(profile));
    }, 800);
    return () => clearTimeout(timer);
  }, [profile, userId, saveProfile]);

  return <ProfileContext.Provider value={{ profile, update }}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
