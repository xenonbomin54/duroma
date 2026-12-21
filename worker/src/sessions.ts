// Saved login sessions: the cookies of a site the user signed in to (themselves, in the live
// view, or with a saved login), so the agent's next browser is already signed in there. Kept in
// KV encrypted with TOKEN_KEY, one entry per user and site, for 30 days; the user can delete them
// in Connections.

import { decrypt, encrypt } from './crypto';

// A cookie as the browser gives it (CDP Network.Cookie), trimmed to what is needed to set it again.
export type SavedCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
};

export type SessionStore = {
  load(site: string): Promise<SavedCookie[] | null>;
  save(site: string, cookies: SavedCookie[]): Promise<void>;
  list(): Promise<{ site: string; savedAt: string }[]>;
  remove(site: string): Promise<void>;
};

const TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_BYTES = 100_000;
const prefix = (uid: string) => `cookies:${uid}:`;

export function sessionStore(env: Cloudflare.Env, uid: string): SessionStore | null {
  if (!env.TOKEN_KEY) return null;
  const kv = env.GOOGLE_TOKENS;
  return {
    async load(site) {
      const sealed = await kv.get(prefix(uid) + site);
      if (!sealed) return null;
      try {
        return JSON.parse(await decrypt(env.TOKEN_KEY!, sealed)) as SavedCookie[];
      } catch {
        return null;
      }
    },
    async save(site, cookies) {
      const now = Date.now() / 1000;
      const keep = cookies.filter((c) => !c.expires || c.expires < 0 || c.expires > now);
      if (keep.length === 0) return;
      const data = JSON.stringify(keep);
      if (data.length > MAX_BYTES) return;
      await kv.put(prefix(uid) + site, await encrypt(env.TOKEN_KEY!, data), {
        expirationTtl: TTL_SECONDS,
        metadata: { site, savedAt: new Date().toISOString() },
      });
    },
    async list() {
      const res = await kv.list<{ site: string; savedAt: string }>({ prefix: prefix(uid) });
      return res.keys.map((k) => k.metadata ?? { site: k.name.slice(prefix(uid).length), savedAt: '' });
    },
    async remove(site) {
      await kv.delete(prefix(uid) + site);
    },
  };
}
