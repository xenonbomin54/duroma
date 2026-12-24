import { forgetBrowser } from '@/lib/ownBrowser';
import type { AuthError, Session } from '@supabase/supabase-js';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import type { Birthday } from '@/lib/age';
import { supabase } from '@/lib/supabase';

export type AuthErrorCode =
  | 'invalid_email'
  | 'weak_password'
  | 'password_mismatch'
  | 'terms_required'
  | 'wrong_credentials'
  | 'email_not_confirmed'
  | 'user_exists'
  | 'too_many'
  | 'invalid_code'
  | 'code_expired'
  | 'network'
  | 'failed';

export type SignUpResult = { needsConfirmation: boolean };

type AuthContextValue = {
  // false until the stored session has been read, so screens don't flash the wrong state.
  ready: boolean;
  session: Session | null;
  // true when no Supabase project is configured: the app runs without real accounts.
  demo: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, marketing: boolean, birthday: Birthday) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  saveProfile: (data: Record<string, unknown>) => Promise<void>;
};

export class AuthFailure extends Error {
  constructor(public code: AuthErrorCode) {
    super(code);
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;

export function checkEmail(email: string) {
  if (!EMAIL.test(email.trim())) throw new AuthFailure('invalid_email');
}

export function checkPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw new AuthFailure('weak_password');
}

function toFailure(error: AuthError): AuthFailure {
  const code = error.code ?? '';
  if (code === 'invalid_credentials') return new AuthFailure('wrong_credentials');
  if (code === 'otp_expired') return new AuthFailure('code_expired');
  if (code === 'otp_disabled' || code === 'bad_jwt' || error.message?.toLowerCase().includes('token')) {
    return new AuthFailure('invalid_code');
  }
  if (code === 'email_not_confirmed') return new AuthFailure('email_not_confirmed');
  if (code === 'user_already_exists' || code === 'email_exists') return new AuthFailure('user_exists');
  if (code === 'weak_password') return new AuthFailure('weak_password');
  if (code === 'email_address_invalid' || code === 'validation_failed') return new AuthFailure('invalid_email');
  if (code.startsWith('over_') || error.status === 429) return new AuthFailure('too_many');
  if (error.name === 'AuthRetryableFetchError') return new AuthFailure('network');
  return new AuthFailure('failed');
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: AuthContextValue = {
    ready,
    session,
    demo: !supabase,

    async signIn(email, password) {
      checkEmail(email);
      if (!supabase) return;
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw toFailure(error);
    },

    async signUp(email, password, marketing, birthday) {
      checkEmail(email);
      checkPassword(password);
      if (!supabase) return { needsConfirmation: false };
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { marketing, birthday } },
      });
      if (error) throw toFailure(error);
      // With "Confirm email" on, Supabase returns no session. For an address that is already
      // registered and confirmed it returns a user with no identities and sends no email.
      if (!data.session && data.user && data.user.identities?.length === 0) throw new AuthFailure('user_exists');
      return { needsConfirmation: !data.session };
    },

    async signOut() {
      if (!supabase) return;
      await forgetBrowser();
      await supabase.auth.signOut();
    },

    async resetPassword(email) {
      checkEmail(email);
      if (!supabase) return;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw toFailure(error);
    },

    async verifyEmail(email, code) {
      const token = code.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) throw new AuthFailure('invalid_code');
      if (!supabase) return;
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
      if (error) throw toFailure(error);
    },

    async resendConfirmation(email) {
      checkEmail(email);
      if (!supabase) return;
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
      if (error) throw toFailure(error);
    },

    async saveProfile(data) {
      if (!supabase || !session) return;
      const { error } = await supabase.auth.updateUser({ data });
      if (error) console.warn('profile not saved', error.message);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// The current access token, for calls to the agent Worker.
export async function accessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
