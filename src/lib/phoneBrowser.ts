// Drives the browser inside the phone app (components/PhoneBrowser.native.tsx) for the agent. The
// Worker sends one step at a time (worker/src/phone.ts); it is carried out in the WebView with
// injected JavaScript and the page is sent back as text. No React in here: the component gives it
// a view to work with and shows its state.
import { BROWSES, checkUrl, COMMITS, FIELD_KIND, LABEL, onElement, SNAPSHOT, type Snapshot } from '../../worker/src/page';

export type PhoneCommand = {
  action: 'open' | 'click' | 'type' | 'select' | 'scroll' | 'back' | 'read' | 'confirm' | 'handoff';
  url?: string;
  element?: number;
  text?: string;
  submit?: boolean;
  option?: string;
  direction?: 'up' | 'down';
  summary?: string;
};
// `note` is one of the Worker's NOTES (worker/src/phone.ts).
export type PhoneResult = { note?: string; page?: Snapshot };

export type PhoneBrowserState = {
  // Where the WebView starts; null: no browser on screen.
  startUrl: string | null;
  // The page now shown.
  url: string;
  action: PhoneCommand['action'] | null;
  // Something only the user can do or decide.
  prompt: { kind: 'confirm' | 'handoff'; summary: string } | null;
};
type View = { inject: (js: string) => void };

const LOAD_MS = 15_000;
const EVAL_MS = 6_000;
const MAX_PAGE_TEXT = 60_000;
const IDLE: PhoneBrowserState = { startUrl: null, url: '', action: null, prompt: null };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Shows where the agent is acting: a ring around the element that fades out.
const RING = `const mark = (x) => { try {
    const r = x.getBoundingClientRect(); const d = document.createElement('div');
    d.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:3px solid #000;border-radius:8px;box-shadow:0 0 0 2px #fff;transition:opacity .5s .4s;left:' + (r.left - 5) + 'px;top:' + (r.top - 5) + 'px;width:' + (r.width + 4) + 'px;height:' + (r.height + 4) + 'px';
    document.documentElement.appendChild(d); setTimeout(() => { d.style.opacity = '0'; }, 30); setTimeout(() => d.remove(), 1100);
  } catch (err) {} };`;

// Presses like a finger would. It answers first and acts a moment later: the click may leave the page.
const PRESS = `${RING}
  let x = e; const st = getComputedStyle(e); const b = e.getBoundingClientRect();
  if ((e.type === 'checkbox' || e.type === 'radio') && (b.width < 4 || b.height < 4 || st.opacity === '0') && e.labels && e.labels[0]) x = e.labels[0];
  const a = e.closest('a'); if (a) a.removeAttribute('target');
  x.scrollIntoView({ block: 'center' }); mark(x);
  setTimeout(() => {
    const r = x.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    x.dispatchEvent(new PointerEvent('pointerdown', { ...o, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    x.dispatchEvent(new MouseEvent('mousedown', o));
    x.dispatchEvent(new PointerEvent('pointerup', { ...o, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    x.dispatchEvent(new MouseEvent('mouseup', o));
    x.click();
  }, 250);
  return true;`;

// Sets a value the way React and Vue pages notice, then presses Enter when asked.
const typeInto = (text: string, submit: boolean) => `${RING}
  const text = ${JSON.stringify(text)};
  e.scrollIntoView({ block: 'center' }); mark(e); e.focus();
  if (e.isContentEditable) { document.execCommand('selectAll'); document.execCommand('insertText', false, text); }
  else {
    const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, text);
    e.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (${submit}) setTimeout(() => {
    const k = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    const here = location.href;
    const go = e.dispatchEvent(new KeyboardEvent('keydown', k)) && e.dispatchEvent(new KeyboardEvent('keypress', k));
    e.dispatchEvent(new KeyboardEvent('keyup', k));
    if (go && e.form && location.href === here) { if (e.form.requestSubmit) e.form.requestSubmit(); else e.form.submit(); }
  }, 250);
  return true;`;

const pick = (option: string) => `const w = ${JSON.stringify(option)}; const options = Array.from(e.options || []);
  const hit = options.find((o) => o.text.trim() === w) || options.find((o) => o.value === w || (w && o.text.includes(w)));
  if (!hit) return false;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, hit.value);
  e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
  return true;`;

export class PhoneBrowserDriver {
  state = IDLE;
  private listeners = new Set<() => void>();
  private view: View | null = null;
  private loading = false;
  private nextId = 1;
  private evals = new Map<string, (value: unknown) => void>();
  private answerPrompt: ((ok: boolean) => void) | null = null;
  // The page on which the user approved one purchase, booking…
  private approvedOn: string | null = null;
  // The user closed the browser during this answer: no more steps until the next question.
  private closed = false;
  private onClosed: (() => void) | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;
  private set(change: Partial<PhoneBrowserState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((l) => l());
  }

  // ---- From the component ----

  attach(view: View | null) {
    this.view = view;
  }
  loadStarted(url: string) {
    this.loading = true;
    this.moved(url);
  }
  loadEnded(url: string) {
    this.loading = false;
    this.moved(url);
  }
  moved(url: string) {
    if (/^https?:/i.test(url) && url !== this.state.url && this.state.startUrl) this.set({ url });
  }
  message(data: string) {
    try {
      const m = JSON.parse(data) as { dm?: string; v?: unknown };
      if (typeof m.dm === 'string') this.evals.get(m.dm)?.(m.v);
    } catch {
      // Something the page itself posted.
    }
  }
  // Which addresses the WebView may go to: public web pages, and what pages embed. Links into
  // other apps (intent:, itms-apps:, …) and private addresses stay closed.
  allows(url: string, topFrame: boolean) {
    if (/^https?:/i.test(url)) return typeof checkUrl(url) !== 'string';
    return url === 'about:blank' || (!topFrame && /^(about|blob|data):/i.test(url));
  }
  // The user's answer to the bar on top: approve / I'm done, or cancel.
  answer(ok: boolean) {
    this.answerPrompt?.(ok);
  }
  // The user closed the browser.
  close() {
    this.closed = true;
    this.hide();
    this.onClosed?.();
  }

  // ---- From the agent ----

  // The answer is finished: put the browser away. Sign-ins stay in the WebView's own cookie store.
  finish() {
    this.closed = false;
    if (this.state !== IDLE) this.hide();
  }

  async run(command: PhoneCommand): Promise<PhoneResult> {
    if (this.closed) return { note: 'closed' };
    if (this.listeners.size === 0) return { note: 'busy' };
    const stopped = new Promise<PhoneResult>((resolve) => (this.onClosed = () => resolve({ note: 'closed' })));
    this.set({ action: command.action });
    try {
      return await Promise.race([this.perform(command), stopped]);
    } finally {
      this.onClosed = null;
      if (this.state !== IDLE) this.set({ action: null });
    }
  }

  private hide() {
    this.answerPrompt?.(false);
    this.view = null;
    this.loading = false;
    this.approvedOn = null;
    this.evals.clear();
    this.state = IDLE;
    this.listeners.forEach((l) => l());
  }

  private async perform(c: PhoneCommand): Promise<PhoneResult> {
    if (c.action === 'open') {
      const url = checkUrl(c.url ?? '');
      if (typeof url === 'string') return { note: 'bad_url' };
      const before = this.state.startUrl ? this.state.url : null;
      this.loading = true;
      if (this.view && this.state.startUrl) {
        this.view.inject(`location.assign(${JSON.stringify(url.toString())}); true;`);
        // Only a new #anchor: nothing loads.
        if (url.toString().split('#')[0] === this.state.url.split('#')[0] && url.hash) this.loading = false;
      } else this.set({ startUrl: url.toString(), url: url.toString() });
      const seen = await this.look();
      // Still loading and still the old page: a download, or a site that doesn't answer.
      return seen.note === 'slow' && seen.page?.url === before ? { ...seen, note: 'not_opened' } : seen;
    }
    if (!this.state.startUrl) return { note: 'no_page' };
    const el = c.element ?? 0;

    if (c.action === 'confirm' || c.action === 'handoff') {
      const ok = await new Promise<boolean>((resolve) => {
        this.answerPrompt = resolve;
        this.set({ prompt: { kind: c.action as 'confirm' | 'handoff', summary: c.summary ?? '' } });
      });
      this.answerPrompt = null;
      if (this.state.startUrl) this.set({ prompt: null });
      if (c.action === 'confirm') {
        if (ok) this.approvedOn = this.state.url;
        return { note: ok ? 'approved' : 'declined' };
      }
      return ok ? this.look('done') : { note: 'cancelled' };
    }
    if (c.action === 'click') {
      const label = await this.evaluate(onElement(el, LABEL));
      if (typeof label !== 'string') return this.look('missing');
      if (COMMITS.test(label) && !BROWSES.test(label)) {
        if (this.approvedOn !== this.state.url) return { note: 'needs_approval' };
        this.approvedOn = null;
      }
      await this.evaluate(onElement(el, PRESS));
      return this.look();
    }
    if (c.action === 'type') {
      const kind = await this.evaluate(onElement(el, FIELD_KIND));
      if (typeof kind !== 'string') return this.look('missing');
      if (kind !== 'ok') return { note: 'secret' };
      await this.evaluate(onElement(el, typeInto(c.text ?? '', !!c.submit)));
      return this.look();
    }
    if (c.action === 'select') {
      const picked = await this.evaluate(onElement(el, pick(c.option ?? '')));
      return picked === true ? this.look() : picked === false ? { note: 'no_option' } : this.look('missing');
    }
    if (c.action === 'scroll') {
      await this.evaluate(`(window.scrollBy(0, ${c.direction === 'up' ? -1 : 1} * window.innerHeight * 0.85), true)`);
      return this.look();
    }
    if (c.action === 'back') {
      this.view?.inject('history.back(); true;');
      return this.look();
    }
    if (c.action === 'read') return this.look();
    return { note: 'busy' };
  }

  // Waits for the page to settle and reads it.
  private async look(note?: string): Promise<PhoneResult> {
    const until = Date.now() + LOAD_MS;
    await sleep(900);
    while (this.loading && Date.now() < until) await sleep(100);
    const slow = this.loading;
    await sleep(500);
    for (let i = 0; i < 3; i++) {
      // Unanswered when the page is just being replaced, or a pop-up is waiting for the user.
      const page = (await this.evaluate(SNAPSHOT)) as Snapshot | null;
      if (page && typeof page === 'object' && /^https?:/i.test(page.url)) {
        this.moved(page.url);
        return { note: note ?? (slow ? 'slow' : undefined), page: { ...page, text: page.text.slice(0, MAX_PAGE_TEXT) } };
      }
      if (this.closed) break;
      await sleep(700);
    }
    return { note: 'no_answer' };
  }

  // The value of an expression in the page; null when it fails or doesn't answer in time.
  private evaluate(js: string): Promise<unknown> {
    const view = this.view;
    if (!view) return Promise.resolve(null);
    const id = `${this.nextId++}-${Math.random().toString(36).slice(2)}`;
    return new Promise((resolve) => {
      const finish = (v: unknown) => {
        clearTimeout(timer);
        this.evals.delete(id);
        resolve(v ?? null);
      };
      const timer = setTimeout(() => finish(null), EVAL_MS);
      this.evals.set(id, finish);
      view.inject(
        `(() => { let v = null; try { v = ${js}; } catch (e) {} window.ReactNativeWebView.postMessage(JSON.stringify({ dm: ${JSON.stringify(id)}, v })); })(); true;`,
      );
    });
  }
}

export const phoneBrowser = new PhoneBrowserDriver();
