// Children under 14 can't have an account (terms, article 4), so the age is asked before sign-up.
export const MIN_AGE = 14;

export type Birthday = { month: string; day: string; year: string };

export type AgeCheck = 'ok' | 'invalid' | 'too_young';

export function checkAge(b: Birthday | undefined | null, now = new Date()): AgeCheck {
  const [y, m, d] = [b?.year, b?.month, b?.day].map(Number);
  if (!y || !m || !d || y < now.getFullYear() - 120) return 'invalid';
  // A day that doesn't exist (31 April) rolls over to another month.
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d || date > now) return 'invalid';
  return new Date(y + MIN_AGE, m - 1, d) <= now ? 'ok' : 'too_young';
}
