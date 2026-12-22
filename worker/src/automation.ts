// Briefings and drafts that run without the app open: a daily briefing (at the user's hour) and drafts
// for new mail. One Durable Object per user keeps their settings, what was already looked at, and
// the results the app shows; a KV index (`auto:<uid>`, written only when settings change) tells the
// cron which users to run. The work itself (reading mail, asking the model) is the agent's, passed
// in from index.ts with setRunner.

import { DurableObject } from 'cloudflare:workers';

export type Lang = 'en' | 'ko';
export type Settings = {
  briefing: boolean;
  drafts: boolean;
  lang: Lang;
  timeZone: string;
  // The briefing's hour in the user's own time zone (0-23).
  hour: number;
  // Paid (no limits): drafts are checked every 10 minutes with no daily cap.
  unlimited: boolean;
};
export type JobKind = 'briefing' | 'drafts';
// What a run produced, shown in the app; opening it makes a chat with the text and the cards.
export type Item = {
  id: string;
  kind: JobKind;
  title: string;
  text: string;
  sources: { title: string; url: string }[];
  actions: unknown[];
  createdAt: number;
  opened: boolean;
};
export type JobResult = { title: string; text: string; sources: Item['sources']; actions: unknown[] } | null;

// The state a job reads and updates (mail already looked at, drafts made today).
export type JobState = {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
};
type Runner = (env: Cloudflare.Env, uid: string, kind: JobKind, settings: Settings, state: JobState) => Promise<JobResult>;

let runner: Runner | null = null;
export const setRunner = (r: Runner) => void (runner = r);

const MAX_ITEMS = 30;
const ITEM_DAYS = 14;
// Manual "run now" on the free plan: this many per UTC day.
const FREE_MANUAL_RUNS = 1;

export const DEFAULT_SETTINGS: Settings = { briefing: false, drafts: false, lang: 'ko', timeZone: 'Asia/Seoul', hour: 9, unlimited: false };
const indexKey = (uid: string) => `auto:${uid}`;
const today = () => new Date().toISOString().slice(0, 10);

export class Automation extends DurableObject<Cloudflare.Env> {
  private running = new Set<JobKind>();

  async settings(): Promise<Settings> {
    return { ...DEFAULT_SETTINGS, ...((await this.ctx.storage.get<Settings>('settings')) ?? {}) };
  }

  // Saves the settings and the cron's index entry (removed when nothing is on).
  async save(uid: string, next: Settings): Promise<Settings> {
    await this.ctx.storage.put('settings', next);
    if (next.briefing || next.drafts) {
      await this.env.GOOGLE_TOKENS.put(indexKey(uid), '1', {
        metadata: { briefing: next.briefing, drafts: next.drafts, unlimited: next.unlimited, hour: next.hour, tz: next.timeZone },
      });
    } else {
      await this.env.GOOGLE_TOKENS.delete(indexKey(uid));
    }
    return next;
  }

  async items(): Promise<Item[]> {
    const cutoff = Date.now() - ITEM_DAYS * 24 * 60 * 60 * 1000;
    return ((await this.ctx.storage.get<Item[]>('items')) ?? []).filter((i) => i.createdAt > cutoff);
  }

  async markOpened(id: string) {
    const items = await this.items();
    await this.ctx.storage.put(
      'items',
      items.map((i) => (i.id === id ? { ...i, opened: true } : i)),
    );
  }

  async remove(id: string) {
    await this.ctx.storage.put(
      'items',
      (await this.items()).filter((i) => i.id !== id),
    );
  }

  // A run asked for in the app. Free: once a day per kind.
  async runNow(uid: string, kind: JobKind): Promise<'ok' | 'empty' | 'limit' | 'busy' | 'failed'> {
    const s = await this.settings();
    // Local testing (see BROWSER_ALLOW_PRIVATE in index.ts) has no daily cap.
    const localTest = this.env.BROWSER_ALLOW_PRIVATE === 'true' && !(this.env.SUPABASE_URL as string);
    if (!s.unlimited && !localTest) {
      const key = `manual:${kind}:${today()}`;
      const used = (await this.ctx.storage.get<number>(key)) ?? 0;
      if (used >= FREE_MANUAL_RUNS) return 'limit';
      await this.ctx.storage.put(key, used + 1);
    }
    return this.run(uid, kind, true);
  }

  // The cron only queues a job; it runs in this object's alarm, so the cron returns at once and
  // each user's run has its own time and limits.
  async enqueue(uid: string, kind: JobKind) {
    const pending = new Set((await this.ctx.storage.get<JobKind[]>('pending')) ?? []);
    pending.add(kind);
    await this.ctx.storage.put({ pending: [...pending], uid });
    await this.ctx.storage.setAlarm(Date.now());
  }

  async alarm() {
    const uid = await this.ctx.storage.get<string>('uid');
    const pending = (await this.ctx.storage.get<JobKind[]>('pending')) ?? [];
    await this.ctx.storage.put('pending', []);
    if (!uid) return;
    for (const kind of pending) await this.run(uid, kind);
  }

  // `manual`: the user asked, so a briefing runs even when switched off.
  async run(uid: string, kind: JobKind, manual = false): Promise<'ok' | 'empty' | 'busy' | 'failed'> {
    const s = await this.settings();
    if (!manual && !(kind === 'briefing' ? s.briefing : s.drafts)) return 'empty';
    if (!runner || this.running.has(kind)) return 'busy';
    this.running.add(kind);
    try {
      const state: JobState = {
        get: (key) => this.ctx.storage.get(`state:${kind}:${key}`),
        put: (key, value) => this.ctx.storage.put(`state:${kind}:${key}`, value),
      };
      const result = await runner(this.env, uid, kind, s, state);
      if (!result) return 'empty';
      const item: Item = { id: crypto.randomUUID(), kind, ...result, createdAt: Date.now(), opened: false };
      await this.ctx.storage.put('items', [item, ...(await this.items())].slice(0, MAX_ITEMS));
      return 'ok';
    } catch (e) {
      console.error('automation failed', kind, String(e).slice(0, 300));
      return 'failed';
    } finally {
      this.running.delete(kind);
    }
  }
}

export const automationFor = (env: Cloudflare.Env, uid: string) => env.AUTOMATION.get(env.AUTOMATION.idFromName(uid));

// The local hour and minute of an instant in a time zone (cached per zone for one cron run).
function localClock(at: Date, tz: string, cache: Map<string, [number, number]>): [number, number] {
  let v = cache.get(tz);
  if (!v) {
    try {
      const p = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(at).map((x) => [x.type, x.value]),
      );
      v = [+p.hour % 24, +p.minute];
    } catch {
      v = [at.getUTCHours(), at.getUTCMinutes()];
    }
    cache.set(tz, v);
  }
  return v;
}

// The cron: every 10 minutes. Briefings at each user's chosen hour in their time zone (older
// entries without one: 00:00 UTC); drafts every run for paid users and once an hour on the free plan.
export async function cron(env: Cloudflare.Env, at: Date) {
  const minute = at.getUTCMinutes();
  const clocks = new Map<string, [number, number]>();
  const isBriefingTime = (m: { hour?: number; tz?: string }) => {
    if (typeof m.hour !== 'number' || !m.tz) return at.getUTCHours() === 0 && minute < 10;
    const [h, min] = localClock(at, m.tz, clocks);
    return h === m.hour && min < 10;
  };
  const freeDraftTime = minute < 10;
  const users: { uid: string; kind: JobKind }[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.GOOGLE_TOKENS.list<{ briefing?: boolean; drafts?: boolean; unlimited?: boolean; hour?: number; tz?: string }>({ prefix: 'auto:', cursor });
    for (const k of page.keys) {
      const uid = k.name.slice('auto:'.length);
      const m = k.metadata ?? {};
      const briefingTime = !!m.briefing && isBriefingTime(m);
      if (m.briefing && briefingTime) users.push({ uid, kind: 'briefing' });
      // Not in the same run as the briefing, which already drafts replies.
      if (m.drafts && !(m.briefing && briefingTime) && (m.unlimited || freeDraftTime)) users.push({ uid, kind: 'drafts' });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  if (users.length) console.log('automation queued', users.length, 'jobs');
  for (let i = 0; i < users.length; i += 20) {
    await Promise.allSettled(users.slice(i, i + 20).map(({ uid, kind }) => automationFor(env, uid).enqueue(uid, kind)));
  }
}

declare global {
  namespace Cloudflare {
    interface Env {
      AUTOMATION: DurableObjectNamespace<Automation>;
    }
  }
}
