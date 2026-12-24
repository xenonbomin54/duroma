// Questions the agent asks the user in the middle of a run: a login, a verification code or card
// details (a secure card in the app), or approval before a purchase. The run waits; the app posts
// the answer to /ask; this Durable Object, one per caller, hands it from that request to the
// waiting run. Answers stay in memory only and are never stored.

import { DurableObject } from 'cloudflare:workers';

export class AskBox extends DurableObject {
  private waiting = new Map<string, (answer: string | null) => void>();

  // Resolves with the answer, or null after `ms`.
  async wait(id: string, ms: number): Promise<string | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(null), ms);
      const finish = (answer: string | null) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve(answer);
      };
      this.waiting.set(id, finish);
    });
  }

  // True when a run was waiting for this question.
  async answer(id: string, answer: string): Promise<boolean> {
    const finish = this.waiting.get(id);
    if (!finish) return false;
    finish(answer);
    return true;
  }

  // The easter egg's free Pro week (gift.ts), once per account: when it ends, or null if never taken.
  // Kept here because this object is the account's own and always up to date (KV can lag a minute).
  async giftUntil(): Promise<number | null> {
    return (await this.ctx.storage.get<number>('proGiftUntil')) ?? null;
  }
  async takeGift(ms: number): Promise<{ until: number; fresh: boolean }> {
    const taken = await this.giftUntil();
    if (taken !== null) return { until: taken, fresh: false };
    const until = Date.now() + ms;
    await this.ctx.storage.put('proGiftUntil', until);
    return { until, fresh: true };
  }
}

declare global {
  namespace Cloudflare {
    interface Env {
      ASKS: DurableObjectNamespace<AskBox>;
    }
  }
}

export const askBox = (env: Cloudflare.Env, caller: string) => env.ASKS.get(env.ASKS.idFromName(caller));

const ID = /^[0-9a-f-]{36}$/;
const MAX_VALUE = 200;

// What the app may post: the question's id and either the values, an approval or a cancel.
export function parseAnswer(body: unknown): { id: string; answer: string } | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.id !== 'string' || !ID.test(b.id)) return null;
  const values: Record<string, string> = {};
  if (b.values && typeof b.values === 'object') {
    for (const [k, v] of Object.entries(b.values as Record<string, unknown>)) {
      if (!/^[a-z_]{1,20}$/.test(k) || typeof v !== 'string' || v.length > MAX_VALUE) return null;
      values[k] = v;
    }
  }
  return {
    id: b.id,
    answer: JSON.stringify({ values, save: b.save === true, approved: b.approved === true, cancelled: b.cancelled === true }),
  };
}
