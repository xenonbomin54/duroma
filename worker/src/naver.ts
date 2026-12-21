// Naver Mail through IMAP (imap.naver.com:993, TLS). The user turns on IMAP in Naver Mail's
// settings and gives their Naver ID and password (an app password when they use 2-step
// verification). The login is checked against Naver, then kept in KV encrypted with TOKEN_KEY,
// keyed by Supabase user id; the app never gets it back. Read only: the mailbox is opened with
// EXAMINE and bodies are fetched with BODY.PEEK, so nothing is marked as read.

import { connect } from 'cloudflare:sockets';
import PostalMime from 'postal-mime';
import { decrypt, encrypt } from './crypto';

declare global {
  namespace Cloudflare {
    interface Env {
      // Local testing only (with BROWSER_ALLOW_PRIVATE): a fake IMAP server, "host:port", no TLS.
      NAVER_IMAP_TEST?: string;
    }
  }
}

type Login = { user: string; password: string };
type Stored = Login & { connectedAt: string };

const key = (uid: string) => `naver:${uid}`;
const TIMEOUT_MS = 15_000;
// Bytes of one message read in full: enough for the text of almost any email.
const MAX_MESSAGE = 400_000;
const MAX_BODY = 6000;
// Messages scanned when the server can't search (or for "latest").
const SCAN = 60;

export class NaverLoginError extends Error {}

export const naverConfigured = (env: Cloudflare.Env) => !!env.TOKEN_KEY;

// Naver accepts the ID with or without @naver.com.
export const normalizeUser = (raw: string) => raw.trim().replace(/@naver\.com$/i, '');

const enc = new TextEncoder();
const dec = new TextDecoder();

// One untagged response: its text (literals left as {n}) and the literals' bytes.
type Untagged = { text: string; literals: Uint8Array[] };

class Imap {
  private buf = new Uint8Array(0);
  private tag = 0;
  private constructor(
    private socket: Socket,
    private reader: ReadableStreamDefaultReader<Uint8Array>,
    private writer: WritableStreamDefaultWriter<Uint8Array>,
  ) {}

  static async open(env: Cloudflare.Env): Promise<Imap> {
    const test = env.NAVER_IMAP_TEST;
    const [hostname, port] = test ? [test.split(':')[0], Number(test.split(':')[1])] : ['imap.naver.com', 993];
    const socket = connect({ hostname, port }, { secureTransport: test ? 'off' : 'on', allowHalfOpen: false });
    const imap = new Imap(socket, socket.readable.getReader(), socket.writable.getWriter());
    const greeting = dec.decode(await imap.line());
    if (!greeting.startsWith('* OK')) throw new Error('IMAP server did not greet');
    return imap;
  }

  private async more() {
    const { value, done } = await this.reader.read();
    if (done || !value) throw new Error('IMAP connection closed');
    const next = new Uint8Array(this.buf.length + value.length);
    next.set(this.buf);
    next.set(value, this.buf.length);
    this.buf = next;
  }

  // One line without its CRLF.
  private async line(): Promise<Uint8Array> {
    for (;;) {
      const at = this.buf.findIndex((b, i) => b === 13 && this.buf[i + 1] === 10);
      if (at >= 0) {
        const out = this.buf.slice(0, at);
        this.buf = this.buf.slice(at + 2);
        return out;
      }
      await this.more();
    }
  }

  private async bytes(n: number): Promise<Uint8Array> {
    while (this.buf.length < n) await this.more();
    const out = this.buf.slice(0, n);
    this.buf = this.buf.slice(n);
    return out;
  }

  // Sends a command; `parts` are joined with literals ({n} + continuation) for byte strings.
  async run(...parts: (string | Uint8Array)[]): Promise<Untagged[]> {
    const tag = `A${++this.tag}`;
    const out: Untagged[] = [];
    let first = true;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (typeof p === 'string') {
        await this.writer.write(enc.encode((first ? `${tag} ` : '') + p));
        first = false;
        continue;
      }
      await this.writer.write(enc.encode(`{${p.length}}\r\n`));
      // Wait for the server's go-ahead ("+ ...").
      for (;;) {
        const l = dec.decode(await this.line());
        if (l.startsWith('+')) break;
        if (l.startsWith(`${tag} `)) throw new Error(`IMAP: ${l.slice(tag.length + 1, 200)}`);
      }
      await this.writer.write(p);
    }
    await this.writer.write(enc.encode('\r\n'));

    for (;;) {
      let text = dec.decode(await this.line());
      if (text.startsWith(`${tag} `)) {
        const status = text.slice(tag.length + 1);
        if (!status.startsWith('OK')) throw new ImapNo(status.slice(0, 200));
        return out;
      }
      const literals: Uint8Array[] = [];
      // A line ending in {n} is followed by n bytes, then the rest of the line.
      let m = text.match(/\{(\d+)\}$/);
      while (m) {
        literals.push(await this.bytes(Number(m[1])));
        const rest = dec.decode(await this.line());
        text += rest;
        m = rest.match(/\{(\d+)\}$/);
      }
      if (text.startsWith('*')) out.push({ text, literals });
    }
  }

  async close() {
    try {
      await Promise.race([this.run('LOGOUT'), new Promise((r) => setTimeout(r, 2000))]);
    } catch {
      // closing anyway
    }
    await this.socket.close().catch(() => {});
  }
}

class ImapNo extends Error {}

const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

// Opens a session, runs `work`, and always closes it.
async function session<T>(env: Cloudflare.Env, login: Login, work: (imap: Imap) => Promise<T>): Promise<T> {
  let imap: Imap | null = null;
  const timer = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('IMAP timed out')), TIMEOUT_MS));
  try {
    return await Promise.race([
      (async () => {
        imap = await Imap.open(env);
        try {
          // A non-ASCII password goes as a literal; ASCII ones quoted.
          if (/^[\x20-\x7e]*$/.test(login.password) && /^[\x20-\x7e]*$/.test(login.user)) {
            await imap.run(`LOGIN ${quote(login.user)} ${quote(login.password)}`);
          } else {
            await imap.run('LOGIN ', enc.encode(login.user), ' ', enc.encode(login.password));
          }
        } catch (e) {
          if (e instanceof ImapNo) throw new NaverLoginError(e.message);
          throw e;
        }
        return work(imap);
      })(),
      timer,
    ]);
  } finally {
    await (imap as Imap | null)?.close();
  }
}

// Checks the login against Naver, then saves it.
export async function connectNaver(env: Cloudflare.Env, uid: string, login: Login) {
  const user = normalizeUser(login.user);
  await session(env, { user, password: login.password }, async (imap) => {
    await imap.run('EXAMINE INBOX');
  });
  const stored: Stored = { user, password: login.password, connectedAt: new Date().toISOString() };
  await env.GOOGLE_TOKENS.put(key(uid), await encrypt(env.TOKEN_KEY!, JSON.stringify(stored)));
  return user;
}

async function load(env: Cloudflare.Env, uid: string): Promise<Stored | null> {
  const sealed = await env.GOOGLE_TOKENS.get(key(uid));
  if (!sealed || !env.TOKEN_KEY) return null;
  try {
    return JSON.parse(await decrypt(env.TOKEN_KEY, sealed)) as Stored;
  } catch {
    return null;
  }
}

export async function naverStatus(env: Cloudflare.Env, uid: string) {
  const s = await load(env, uid);
  return { connected: !!s, email: s ? `${s.user}@naver.com` : null };
}

export const disconnectNaver = (env: Cloudflare.Env, uid: string) => env.GOOGLE_TOKENS.delete(key(uid));

export type NaverMail = { env: Cloudflare.Env; login: Login; email: string };

export async function naverClient(env: Cloudflare.Env, uid: string): Promise<NaverMail | null> {
  const s = await load(env, uid);
  return s ? { env, login: { user: s.user, password: s.password }, email: `${s.user}@naver.com` } : null;
}

const addr = (a: unknown) => {
  const m = a as { name?: string; address?: string } | undefined;
  if (!m) return '';
  return m.name ? `${m.name} <${m.address ?? ''}>` : (m.address ?? '');
};

type Summary = { id: string; from: string; subject: string; date: string; unread: boolean };

// Headers of the messages with these UIDs, newest first.
async function summaries(imap: Imap, uids: number[]): Promise<Summary[]> {
  if (uids.length === 0) return [];
  const res = await imap.run(`UID FETCH ${uids.join(',')} (UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])`);
  const out: (Summary & { n: number })[] = [];
  for (const r of res) {
    const uid = Number(r.text.match(/UID (\d+)/)?.[1]);
    if (!uid || r.literals.length === 0) continue;
    const head = await PostalMime.parse(new Uint8Array([...r.literals[r.literals.length - 1], 13, 10]));
    out.push({
      n: uid,
      id: String(uid),
      from: addr(head.from),
      subject: head.subject ?? '',
      date: head.date ?? '',
      unread: !/\\Seen/.test(r.text),
    });
  }
  return out.sort((a, b) => b.n - a.n).map(({ n: _n, ...s }) => s);
}

const lastUids = (found: Untagged[]) =>
  found
    .flatMap((r) => (r.text.startsWith('* SEARCH') ? r.text.slice(8).trim().split(/\s+/) : []))
    .map(Number)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);

// The newest messages in the inbox, or those whose sender or subject matches `query`.
export async function naverSearch(m: NaverMail, query: string, max: number): Promise<Summary[]> {
  return session(m.env, m.login, async (imap) => {
    await imap.run('EXAMINE INBOX');
    const q = query.trim();
    if (!q) return summaries(imap, lastUids(await imap.run('UID SEARCH ALL')).slice(-max));
    try {
      const found = lastUids(await imap.run('UID SEARCH CHARSET UTF-8 OR SUBJECT ', enc.encode(q), ' FROM ', enc.encode(q)));
      return summaries(imap, found.slice(-max));
    } catch (e) {
      if (!(e instanceof ImapNo)) throw e;
      // The server can't search this: look through the newest messages instead.
      const recent = await summaries(imap, lastUids(await imap.run('UID SEARCH ALL')).slice(-SCAN));
      const needle = q.toLowerCase();
      return recent.filter((s) => `${s.from} ${s.subject}`.toLowerCase().includes(needle)).slice(0, max);
    }
  });
}

const stripHtml = (html: string) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

export async function naverRead(m: NaverMail, id: string) {
  const uid = Number(id);
  if (!Number.isInteger(uid) || uid < 1) return { error: 'Use an id from naver_mail_search.' };
  return session(m.env, m.login, async (imap) => {
    await imap.run('EXAMINE INBOX');
    const res = await imap.run(`UID FETCH ${uid} (UID BODY.PEEK[]<0.${MAX_MESSAGE}>)`);
    const raw = res.find((r) => r.literals.length > 0)?.literals.at(-1);
    if (!raw) return { error: 'No email with that id.' };
    const mail = await PostalMime.parse(raw);
    const body = (mail.text?.trim() ? mail.text : stripHtml(mail.html ?? '')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
    return {
      id,
      from: addr(mail.from),
      to: (mail.to ?? []).map(addr).join(', '),
      subject: mail.subject ?? '',
      date: mail.date ?? '',
      body: body.length > MAX_BODY ? `${body.slice(0, MAX_BODY)}…` : body,
      attachments: mail.attachments.map((a) => a.filename).filter(Boolean),
    };
  });
}
