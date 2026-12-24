// The browser inside the user's own app (a WebView on phones, a panel in the desktop app), used
// instead of the agent's cloud browser when the app offers it: no browser minutes, the device's own
// connection, and sign-ins that stay on the device. The Worker sends one command at a time over the answer's stream; the app
// carries it out on screen (src/lib/phoneBrowser.ts) and posts the page back to /device.
//
// The user watches it happen. The app itself holds the limits that matter: no private addresses,
// nothing typed into password, card or code fields, and no buying or paying without its approval.

import type { BrowserArgs, BrowserStep } from './browser';
import { describePage, MAX_ELEMENTS, type Snapshot } from './page';

// The user's own browser costs nothing to keep open, so it gets more steps than the cloud one.
export const MAX_PHONE_STEPS = 25;
// A step on the phone, and one that waits for the user.
const STEP_MS = 60_000;
const USER_MS = 300_000;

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

// How a command went, when there is more to say than the page.
const NOTES = {
  closed: 'The user closed the browser. Stop using it: say briefly what was done so far and ask what they want.',
  busy: 'The app could not run this step. Tell the user in one short sentence and help another way.',
  bad_url: 'That address cannot be opened (only public http and https pages).',
  no_page: 'No page is open. Use action open with a url first.',
  missing: 'That element is no longer on the page. Here is the page now.',
  secret:
    'That is a password, card or verification code field. You cannot type into it: use action handoff so the user fills it in themselves.',
  needs_approval:
    'That looks like it completes a purchase, payment, booking or sign-up. First call browser with action confirm and a one-line summary (what, price, where); click it only after the user approves.',
  no_option: 'There is no such option in that list. Use one of the options shown.',
  slow: 'The page is slow or did not finish loading; this is what it shows so far.',
  not_opened: 'That address did not open (it may be a file download, or not answer). The browser still shows the page before it; do not try the same address again.',
  load_failed: 'The page could not be loaded: the address may be wrong, or the site or the connection is down.',
  no_answer: 'The page did not respond (it may be showing a pop-up to the user, or failed to load). Look again with read, or try another way.',
  approved: 'The user approved. Now click the button that completes it.',
  declined: 'The user did not approve. Do not complete it; ask what they want instead.',
  done: 'The user says they finished this step. Check the page: if it is done (or they are signed in now), continue the task; if not, tell them what you see and ask.',
  cancelled: 'The user cancelled this step. Do not try again by yourself; ask what they want to do.',
} as const;
type Note = keyof typeof NOTES;

export type PhoneResult = { note?: Note; page?: Snapshot };

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// What the app posts to /device: the command's id and its result.
export function parseResult(body: unknown): { id: string; result: PhoneResult } | null {
  const b = body as { id?: unknown; note?: unknown; page?: Record<string, unknown> } | null;
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/.test(b.id)) return null;
  const result: PhoneResult = {};
  if (typeof b.note === 'string' && Object.hasOwn(NOTES, b.note)) result.note = b.note as Note;
  if (b.page && typeof b.page === 'object') {
    const p = b.page;
    const elements = Array.isArray(p.elements) ? p.elements : [];
    result.page = {
      url: text(p.url, 2000),
      title: text(p.title, 200),
      text: text(p.text, 60_000),
      elements: elements.slice(0, MAX_ELEMENTS).map((e) => text(e, 900)),
      scrolled: num(p.scrolled),
      height: num(p.height),
      vh: Math.max(1, num(p.vh)),
    };
  }
  return { id: b.id, result };
}

export class PhoneBrowser {
  started = false;
  private steps = 0;
  private closed = false;

  // `run` hands the command to the app and waits up to `ms` for its result (null: none came).
  constructor(private run: (command: PhoneCommand, ms: number) => Promise<PhoneResult | null>) {}

  async step(args: BrowserArgs): Promise<BrowserStep> {
    if (this.closed) return { text: NOTES.closed };
    if (++this.steps > MAX_PHONE_STEPS) return { text: 'Browser step limit reached for this question. Answer with what you found.' };
    const action = String(args.action ?? '') as PhoneCommand['action'] | 'secure_fill';
    if (action === 'secure_fill') return { text: NOTES.secret };

    const command: PhoneCommand = { action };
    const element = Number(args.element);
    if (action === 'open') command.url = text(args.url, 2000);
    if (action === 'click' || action === 'type' || action === 'select') {
      if (!Number.isInteger(element) || element < 1) return { text: 'Give element: the number of a button, link or field from the last page view.' };
      command.element = element;
    }
    if (action === 'type') {
      command.text = text(args.text, 2000);
      command.submit = args.submit === true;
    }
    if (action === 'select') command.option = text(args.option, 200).trim();
    if (action === 'scroll') command.direction = args.direction === 'up' ? 'up' : 'down';
    if (action === 'confirm' || action === 'handoff') {
      command.summary = (text(args.summary, 400) || text(args.text, 400)).trim();
      if (!command.summary) return { text: 'Give summary: one line for the user (what will happen or what to do).' };
    }

    this.started = true;
    const waits = action === 'confirm' || action === 'handoff';
    const result = await this.run(command, waits ? USER_MS : STEP_MS);
    if (!result) return { text: waits ? 'The user did not answer in time. Do not try again by yourself; ask what they want to do.' : NOTES.no_answer };
    if (result.note === 'closed') this.closed = true;
    const note = result.note ? NOTES[result.note] : '';
    if (!result.page) return { text: note || NOTES.no_answer };
    const page = result.page;
    const login = page.elements.some((l) => /^\[\d+\] input\[password\]/.test(l))
      ? 'Login form. If the user asked you to sign in here, your next step is: browser with action "handoff" and a short summary (e.g. "Sign in to Naver"). They sign in themselves in this browser, then you continue. Do not ask for their ID or password in the chat.'
      : '';
    return {
      text: describePage(page, action === 'read' ? Number(args.part) || 1 : 1, note, login),
      visited: { title: page.title || page.url, url: page.url },
    };
  }

  // The app closes its browser itself when the answer ends.
  async close() {}
}
