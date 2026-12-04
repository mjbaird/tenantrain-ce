import type { IEvergreenMessage } from './contract';
import { htmlToText, localDate } from './model';

/**
 * What Evergreen tells Copilot about the screen.
 *
 * Copilot can reload the component's frame at any moment, notably right after "Ask Copilot"
 * sends its follow-up. The reloaded view then shares its context again, and that replaces
 * whatever was shared before. So the message open in the detail panel is part of *every*
 * context update rather than a one-off, and a pending ask is remembered across the reload.
 */

export const MAX_CONTEXT_ITEMS = 40;
export const MAX_BODY_CHARS = 6000;
/** How long a pending "Ask Copilot" is restored after a reload. */
export const PENDING_ASK_MS = 3 * 60 * 1000;
const PENDING_KEY = 'evg-ce.copilot.pendingAsk';

export interface IContextSource {
  sample: boolean;
  dataAsOf: string;
  total: number;
}

const line = (m: IEvergreenMessage): string =>
  `- ${m.id} | ${m.title} | ${(m.services && m.services.length ? m.services : [m.service]).join(', ')} | updated ${localDate(m.lastModified)}` +
  (m.actionRequired ? ` | act by ${localDate(m.actionRequired)}` : '') + (m.isMajor ? ' | major' : '');

/** The full text of one message, as Copilot should read it. */
export function messageFacts(m: IEvergreenMessage): string {
  return [
    `${m.id}: ${m.title}`,
    `Services: ${(m.services || [m.service]).join(', ')}`,
    `Severity: ${m.severity}${m.isMajor ? ' (major change)' : ''}`,
    `Published: ${localDate(m.start)} | Updated: ${localDate(m.lastModified)}${m.actionRequired ? ` | Act by: ${localDate(m.actionRequired)}` : ''}`,
    `Admin center: ${m.url}`,
    '',
    htmlToText(m.body).slice(0, MAX_BODY_CHARS)
  ].join('\n');
}

/** Context text: the open message in full (if any), then the list on screen. */
export function contextText(src: IContextSource, visible: IEvergreenMessage[], open: IEvergreenMessage | undefined): string {
  const parts: string[] = [];
  parts.push(`The user is looking at the Evergreen dashboard (Microsoft 365 Message Center${src.sample ? ', SAMPLE DATA - not this tenant' : ''}, data as of ${localDate(src.dataAsOf)}).`);
  if (open) {
    parts.push(`The detail panel is open on ${open.id}. Its full text, which you can read and summarize:`, messageFacts(open), '');
  }
  parts.push(`The list shows ${visible.length} of ${src.total} messages.` + (visible.length > MAX_CONTEXT_ITEMS ? ` First ${MAX_CONTEXT_ITEMS}:` : ''));
  visible.slice(0, MAX_CONTEXT_ITEMS).forEach((m) => parts.push(line(m)));
  return parts.join('\n');
}

/**
 * The follow-up "Ask Copilot" sends: the request, then the message's full text. The text has to be
 * in the message itself. Copilot passes screen context only with the user's next message, and a
 * block marked for the assistant alone didn't reach Truffle, which then looked the message up
 * again and got only the card. It also says not to look it up.
 */
export function askPrompt(m: IEvergreenMessage): string {
  return `Summarize ${m.id} ("${m.title}") using the message text below: what is changing, who is affected, and what we need to do` +
    (m.actionRequired ? ` before ${localDate(m.actionRequired)}` : '') + `. I'm already looking at it in Evergreen, so no need to look it up again.` +
    `\n\n${askFactsText(m)}`;
}

/** The message's text as it goes into the follow-up. */
export function askFactsText(m: IEvergreenMessage): string {
  return `Message text from Evergreen:\n${messageFacts(m)}`;
}

interface IPendingAsk { id: string; at: number }

function store(): Storage | undefined {
  try { return typeof window !== 'undefined' ? window.sessionStorage : undefined; } catch { return undefined; }
}

export function rememberAsk(id: string, now: number = Date.now()): void {
  try { store()?.setItem(PENDING_KEY, JSON.stringify({ id, at: now } as IPendingAsk)); } catch { /* storage blocked */ }
}

export function forgetAsk(): void {
  try { store()?.removeItem(PENDING_KEY); } catch { /* storage blocked */ }
}

/** The message of an "Ask Copilot" made in the last few minutes, if any. */
export function pendingAsk(now: number = Date.now()): string | undefined {
  try {
    const raw = store()?.getItem(PENDING_KEY);
    if (!raw) return undefined;
    const p = JSON.parse(raw) as IPendingAsk;
    if (typeof p.id !== 'string' || typeof p.at !== 'number' || now - p.at > PENDING_ASK_MS || p.at > now + 60000) {
      forgetAsk();
      return undefined;
    }
    return p.id;
  } catch {
    return undefined;
  }
}
