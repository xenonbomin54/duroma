// Drives the browser inside the app for the agent: a WebView on phones (PhoneBrowser.native.tsx), a
// <webview> in the desktop app (PhoneBrowser.tsx). The Worker sends one step at a time
// (worker/src/phone.ts); it is carried out with JavaScript in the page and the page is sent back
// as text. No React in here: the component gives it a view to work with and shows its state.
//
// The page stays open after an answer, so the next question can go on from it, and the user can
// open and use the browser themselves.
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
  // The agent is using it for an answer now.
  working: boolean;
  // On screen, or put aside behind a small button.
  visible: boolean;
};
// `evaluate`: a view that can hand back a value itself; without it the page posts it (message()).
export type BrowserView = { inject: (js: string) => void; evaluate?: (js: string) => Promise<unknown> };

const LOAD_MS = 15_000;
const EVAL_MS = 6_000;
// The longest wait for a loaded page to stop changing.
const QUIET_MS = 3_500;
const MAX_PAGE_TEXT = 60_000;
const IDLE: PhoneBrowserState = { startUrl: null, url: '', action: null, prompt: null, working: false, visible: false };

// How far the page is: ready to read, a new document since the last look, and how much is on it.
const PROBE = `(() => ({ url: location.href, ready: document.readyState !== 'loading' && !!document.body, fresh: !window.__dm, size: document.getElementsByTagName('*').length + ':' + (document.body ? document.body.innerText.length : 0) }))()`;
type Probe = { url: string; ready: boolean; fresh: boolean; size: string };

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
  private view: BrowserView | null = null;
  private loading = false;
  // The last page could not be loaded (offline, no such site).
  private failed = false;
  // No step was taken for the current answer yet.
  private firstStep = true;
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

  // Phones put the browser away when the answer is ready; beside the chat (desktop) it can stay.
  constructor(private stays = false) {}

  attach(view: BrowserView | null) {
    this.view = view;
  }
  loadStarted(url: string) {
    this.loading = true;
    this.failed = false;
    this.moved(url);
  }
  loadEnded(url: string) {
    this.loading = false;
    this.moved(url);
  }
  loadFailed() {
    this.loading = false;
    this.failed = true;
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
  // The user closed the browser: the page is gone, and a running answer stops using it.
  close() {
    this.closed = this.state.working;
    this.reset();
    this.onClosed?.();
  }
  // Put aside (the agent keeps working) or brought back.
  show(visible: boolean) {
    if (this.state.startUrl) this.set({ visible });
  }
  // The user goes somewhere themselves: an address, or words to search for.
  go(input: string, lang: 'en' | 'ko') {
    const text = input.trim();
    if (!text || this.state.working) return;
    const address = /^https?:\/\//i.test(text) || (/^[^\s]+\.[^\s]{2,}$/.test(text) && !text.includes('@'));
    const url = address ? checkUrl(text) : null;
    this.load(
      url && typeof url !== 'string'
        ? url
        : new URL((lang === 'ko' ? 'https://search.naver.com/search.naver?query=' : 'https://www.google.com/search?q=') + encodeURIComponent(text)),
    );
    this.set({ visible: true });
  }
  // From the menu: the page left open, or a start page.
  open(lang: 'en' | 'ko') {
    if (this.state.startUrl) return this.set({ visible: true });
    this.load(new URL(lang === 'ko' ? 'https://www.naver.com/' : 'https://www.google.com/'));
    this.set({ visible: true });
  }
  back() {
    this.view?.inject('history.back(); true;');
  }
  reload() {
    this.failed = false;
    this.view?.inject('location.reload(); true;');
  }

  // ---- From the agent ----

  // The answer is finished. The page stays open for the next question.
  finish() {
    this.closed = false;
    this.firstStep = true;
    this.answerPrompt?.(false);
    this.approvedOn = null;
    if (this.state.working) this.set({ working: false, action: null, prompt: null, visible: this.stays && this.state.visible });
  }
  // Signed out of duroma: nothing of this user stays on screen.
  forget() {
    this.reset();
    this.closed = false;
  }

  async run(command: PhoneCommand): Promise<PhoneResult> {
    if (this.closed) return { note: 'closed' };
    if (this.listeners.size === 0) return { note: 'busy' };
    const stopped = new Promise<PhoneResult>((resolve) => (this.onClosed = () => resolve({ note: 'closed' })));
    // Comes up once per answer; if the user puts it aside, it stays there until it needs them.
    if (command.action !== 'open' && !this.state.startUrl) return { note: 'no_page' };
    const appear = this.firstStep || command.action === 'confirm' || command.action === 'handoff';
    this.firstStep = false;
    this.set({ action: command.action, working: true, ...(appear ? { visible: true } : {}) });
    try {
      return await Promise.race([this.perform(command), stopped]);
    } finally {
      this.onClosed = null;
      if (this.state.startUrl) this.set({ action: null });
    }
  }

  private load(url: URL) {
    const to = url.toString();
    this.loading = true;
    this.failed = false;
    if (this.view && this.state.startUrl) {
      // Only a new #anchor: nothing loads.
      if (to.split('#')[0] === this.state.url.split('#')[0] && url.hash) this.loading = false;
      this.view.inject(`location.assign(${JSON.stringify(to)}); true;`);
    } else this.set({ startUrl: to, url: to });
  }

  private reset() {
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
      this.load(url);
      const seen = await this.look();
      // Still loading and still the old page: a download, or a site that doesn't answer.
      return seen.note === 'slow' && seen.page?.url === before ? { ...seen, note: 'not_opened' } : seen;
    }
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

  // Waits until the page is there and has stopped changing. False: still loading after LOAD_MS.
  // A new document counts as soon as it can be read; slow pictures and ads are not waited for.
  private async settle(): Promise<boolean> {
    const until = Date.now() + LOAD_MS;
    await sleep(600);
    let last = '';
    let since = 0;
    while (Date.now() < until && !this.closed && !this.failed) {
      const p = (await this.evaluate(PROBE, 1_500)) as Probe | null;
      if (this.view && p?.ready && /^https?:/i.test(p.url) && (!this.loading || p.fresh)) {
        since ||= Date.now();
        if (p.size === last || Date.now() - since > QUIET_MS) return true;
        last = p.size;
      } else {
        since = 0;
        last = '';
      }
      await sleep(250);
    }
    return false;
  }

  // Waits for the page to settle and reads it.
  private async look(note?: string): Promise<PhoneResult> {
    const ready = await this.settle();
    if (this.failed) return { note: 'load_failed' };
    for (let i = 0; i < 3; i++) {
      // Unanswered when the page is just being replaced, or a pop-up is waiting for the user.
      const page = (await this.evaluate(`((window.__dm = 1), ${SNAPSHOT})`)) as Snapshot | null;
      if (page && typeof page === 'object' && /^https?:/i.test(page.url)) {
        this.moved(page.url);
        return { note: note ?? (ready ? undefined : 'slow'), page: { ...page, text: page.text.slice(0, MAX_PAGE_TEXT) } };
      }
      if (this.closed) break;
      await sleep(700);
    }
    return { note: 'no_answer' };
  }

  // The value of an expression in the page; null when it fails or doesn't answer in time.
  private evaluate(js: string, ms = EVAL_MS): Promise<unknown> {
    const view = this.view;
    if (!view) return Promise.resolve(null);
    if (view.evaluate) {
      const value = view.evaluate(`(() => { try { return ${js}; } catch (e) { return null; } })()`).catch(() => null);
      return Promise.race([value.then((v) => v ?? null), sleep(ms).then(() => null)]);
    }
    const id = `${this.nextId++}-${Math.random().toString(36).slice(2)}`;
    return new Promise((resolve) => {
      const finish = (v: unknown) => {
        clearTimeout(timer);
        this.evals.delete(id);
        resolve(v ?? null);
      };
      const timer = setTimeout(() => finish(null), ms);
      this.evals.set(id, finish);
      view.inject(
        `(() => { let v = null; try { v = ${js}; } catch (e) {} window.ReactNativeWebView.postMessage(JSON.stringify({ dm: ${JSON.stringify(id)}, v })); })(); true;`,
      );
    });
  }
}
