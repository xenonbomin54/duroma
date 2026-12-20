// Things the agent may only do after the user says yes. The model's tool call produces a
// PendingAction; the app shows it as a card, and POST /actions/run carries out what the user
// approved (the card's content, checked again here), never what the model asked for on its own.

import { calendarCreate, driveCreateDoc, gmailSend, type GoogleClient } from './google';

export type SendEmail = { id: string; kind: 'send_email'; to: string[]; cc: string[]; subject: string; body: string };
export type CreateEvent = {
  id: string;
  kind: 'create_event';
  title: string;
  start: string;
  end: string;
  timeZone: string;
  attendees: string[];
  location: string;
  description: string;
};
export type CreateDoc = { id: string; kind: 'create_doc'; title: string; content: string };
export type PendingAction = SendEmail | CreateEvent | CreateDoc;

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
// Local date-time as the model writes it (2026-12-21T10:00 or with seconds / an offset).
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

// Google Calendar wants RFC 3339 with seconds: 2026-12-21T10:00 -> 2026-12-21T10:00:00
const withSeconds = (dt: string) => dt.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?!:)/, '$1:00');

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const emails = (v: unknown) =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;]/) : [])
    .map((e) => (typeof e === 'string' ? e.trim() : ''))
    .filter(Boolean)
    .slice(0, 20);

export function validTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

// Returns the action, or a message telling the model what to fix.
export function toAction(kind: string, args: Record<string, unknown>, timeZone: string): PendingAction | string {
  const id = crypto.randomUUID();
  if (kind === 'send_email') {
    const to = emails(args.to);
    const cc = emails(args.cc);
    const bad = [...to, ...cc].filter((e) => !EMAIL.test(e));
    if (to.length === 0) return 'Missing recipient. Ask the user who to send it to.';
    if (bad.length > 0) return `Not valid email addresses: ${bad.join(', ')}. Ask the user for the right address.`;
    const subject = str(args.subject, 200);
    const body = str(args.body, 10000);
    if (!body) return 'The email body is empty.';
    return { id, kind, to, cc, subject, body };
  }
  if (kind === 'create_event') {
    const title = str(args.title, 200);
    const start = withSeconds(str(args.start, 40));
    const end = withSeconds(str(args.end, 40));
    if (!title) return 'Missing event title.';
    if (!DATETIME.test(start) || !DATETIME.test(end)) return 'start and end must be date-times like 2026-12-21T10:00.';
    if (Date.parse(end) <= Date.parse(start)) return 'The event must end after it starts.';
    const attendees = emails(args.attendees);
    const bad = attendees.filter((e) => !EMAIL.test(e));
    if (bad.length > 0) return `Not valid email addresses: ${bad.join(', ')}.`;
    return {
      id,
      kind,
      title,
      start,
      end,
      timeZone,
      attendees,
      location: str(args.location, 200),
      description: str(args.description, 2000),
    };
  }
  if (kind === 'create_doc') {
    const title = str(args.title, 200);
    const content = str(args.content, 50000);
    if (!title || !content) return 'A document needs a title and content.';
    return { id, kind, title, content };
  }
  return 'Unknown action.';
}

// Re-checks an action the app sends back for approval, so a tampered card can't do more.
export function parseApproved(body: unknown): PendingAction | null {
  if (!body || typeof body !== 'object') return null;
  const a = body as Record<string, unknown>;
  const kind = a.kind === 'send_email' || a.kind === 'create_event' || a.kind === 'create_doc' ? a.kind : null;
  if (!kind) return null;
  const checked = toAction(kind, a, validTimeZone(a.timeZone));
  return typeof checked === 'string' ? null : { ...checked, id: str(a.id, 64) || checked.id };
}

export async function run(g: GoogleClient, action: PendingAction) {
  if (action.kind === 'send_email') return gmailSend(g, action);
  if (action.kind === 'create_doc') return driveCreateDoc(g, action);
  return calendarCreate(g, action);
}
