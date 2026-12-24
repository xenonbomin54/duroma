import type { AuthErrorCode } from '@/lib/auth';

// A sign-up in progress: the form is filled in first, and the account is only made once the birthday
// step passes. Kept in memory only (never stored, never in a URL), and the password is dropped as
// soon as the account exists.
type SignUpDraft = {
  email: string;
  password: string;
  marketing: boolean;
  created: boolean;
  // Why the account couldn't be made, for the form to show.
  error?: AuthErrorCode;
};

let draft: SignUpDraft | null = null;

export const signUpDraft = () => draft;

export function startSignUp(email: string, password: string, marketing: boolean) {
  draft = { email: email.trim(), password, marketing, created: false };
}

export function finishSignUp() {
  if (draft) draft = { ...draft, password: '', created: true, error: undefined };
}

// Something in the form needs fixing (an address that is taken, a weak password).
export function returnToForm(error: AuthErrorCode) {
  if (draft) draft.error = error;
}

export function takeFormError(): AuthErrorCode | undefined {
  const error = draft?.error;
  if (draft) draft.error = undefined;
  return error;
}

// The account this device just signed up, as opposed to another one signing in here.
export const isNewAccount = (email?: string | null) => !!draft?.created && draft.email.toLowerCase() === email?.toLowerCase();
