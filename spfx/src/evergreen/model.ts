// Pure view logic: filtering, grouping, sorting. Mirrors the TenantRain Evergreen page's
// behaviour (see docs/plan.md, Phase 3). No DOM, no React - unit tested in model.test.ts.

import type { IEvergreenMessage, ITabDef, JsonDate } from './contract';

export type GroupMode = 'service' | 'category' | 'none';
export type SortMode = 'newest' | 'oldest' | 'published' | 'action' | 'mc';

export const GROUP_OPTIONS: { value: GroupMode; label: string }[] = [
  { value: 'service', label: 'Service' },
  { value: 'category', label: 'Category' },
  { value: 'none', label: 'None' }
];

export const SORT_OPTIONS: { value: SortMode; label: string; short: string }[] = [
  { value: 'newest', label: 'Newest first', short: 'Newest' },
  { value: 'oldest', label: 'Oldest first', short: 'Oldest' },
  { value: 'published', label: 'Recently published', short: 'Published' },
  { value: 'action', label: 'Action-by date', short: 'Action-by' },
  { value: 'mc', label: 'MC number', short: 'MC #' }
];

export interface IFilters {
  /** Category tab keys (OR). Empty = all. */
  tabs: string[];
  /** Service names (a message matches if ANY of its services is selected). Empty = all. */
  services: string[];
  /** Search words (all must match id/title/services/tags/body text). */
  query: string;
  /** Inclusive local dates (YYYY-MM-DD) on lastModified. */
  dateFrom: string;
  dateTo: string;
}

export const EMPTY_FILTERS: IFilters = { tabs: [], services: [], query: '', dateFrom: '', dateTo: '' };

export function hasActiveFilters(f: IFilters): boolean {
  return f.tabs.length > 0 || f.services.length > 0 || !!f.query.trim() || !!f.dateFrom || !!f.dateTo;
}

/** Display label for a service: drop a leading "Microsoft ". */
export function svcLabel(s: string): string {
  return String(s || '').replace(/^microsoft\s+/i, '').trim();
}

export function matchesTab(m: IEvergreenMessage, key: string): boolean {
  if (key === 'all') return true;
  if (key === 'major') return !!m.isMajor;
  if (key === 'critical-high') {
    const sev = String(m.severity || '').toLowerCase();
    return sev === 'critical' || sev === 'high' || !!m.actionRequired;
  }
  return (m.tags || []).some((t) => String(t).toLowerCase() === key);
}

/** Local calendar date YYYY-MM-DD for an ISO date-time ('' when missing/invalid). */
export function localDate(iso: JsonDate | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n: number): string => (n < 10 ? '0' : '') + n;
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

/** Plain text of an HTML body, for search. */
export function htmlToText(html: string): string {
  // Strip until nothing changes, so a nested tag ("<scr<script>ipt>") can't be rebuilt by the strip itself.
  let text = String(html || '');
  let previous: string;
  do {
    previous = text;
    text = text
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      // Block-level tags separate words; inline tags (<b>, <a>, <code>...) don't.
      .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|tr|td|th|table|thead|tbody|blockquote|pre|hr)\b[^>]*>/gi, ' ')
      .replace(/<[^>]*>/g, '');
  } while (text !== previous);
  return text
    // Whatever is left of a broken tag goes too.
    .replace(/[<>]/g, ' ')
    // One pass, so "&amp;lt;" becomes the text "&lt;", not "<".
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_: string, e: string) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lower-cased haystack for search: id, title, services, tags and body text. */
export function searchText(m: IEvergreenMessage): string {
  return [m.id, m.title, ...(m.services || []), ...(m.tags || []), htmlToText(m.body)].join(' ').toLowerCase();
}

export function matchesFilters(m: IEvergreenMessage, f: IFilters, haystack?: string): boolean {
  if (f.tabs.length && !f.tabs.some((k) => matchesTab(m, k))) return false;
  if (f.services.length) {
    const svcs = m.services && m.services.length ? m.services : [m.service];
    if (!svcs.some((s) => f.services.indexOf(s) !== -1)) return false;
  }
  if (f.dateFrom || f.dateTo) {
    const d = localDate(m.lastModified);
    if (d) {
      if (f.dateFrom && d < f.dateFrom) return false;
      if (f.dateTo && d > f.dateTo) return false;
    }
  }
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    const hay = haystack !== undefined ? haystack : searchText(m);
    if (!words.every((w) => hay.indexOf(w) !== -1)) return false;
  }
  return true;
}

const time = (iso: JsonDate | undefined): number => {
  const t = iso ? Date.parse(iso) : NaN;
  return isNaN(t) ? NaN : t;
};
const mcNumber = (id: string): number => parseInt(String(id).replace(/^MC/i, ''), 10) || 0;

/** Returns a new array sorted by the chosen mode (ties: newest update, then id). */
export function sortMessages(messages: IEvergreenMessage[], mode: SortMode): IEvergreenMessage[] {
  const newest = (a: IEvergreenMessage, b: IEvergreenMessage): number =>
    (time(b.lastModified) || 0) - (time(a.lastModified) || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const nullsLast = (x: number, y: number, dir: 1 | -1): number => {
    if (isNaN(x) && isNaN(y)) return 0;
    if (isNaN(x)) return 1;
    if (isNaN(y)) return -1;
    return (x - y) * dir;
  };
  const cmp: Record<SortMode, (a: IEvergreenMessage, b: IEvergreenMessage) => number> = {
    newest,
    oldest: (a, b) => -newest(a, b),
    published: (a, b) => nullsLast(time(a.start), time(b.start), -1) || newest(a, b),
    action: (a, b) => nullsLast(time(a.actionRequired), time(b.actionRequired), 1) || newest(a, b),
    mc: (a, b) => mcNumber(b.id) - mcNumber(a.id)
  };
  return messages.slice().sort(cmp[mode]);
}

export interface IGroup {
  key: string;
  label: string;
  messages: IEvergreenMessage[];
  majorCount: number;
}

/** Category for "Group by category": Urgent > Major > User impact > first tag > Uncategorized. */
export function categoryOf(m: IEvergreenMessage): string {
  if (matchesTab(m, 'critical-high')) return 'Urgent';
  if (m.isMajor) return 'Major update';
  const tags = m.tags || [];
  if (tags.some((t) => String(t).toLowerCase() === 'user impact')) return 'User impact';
  return tags.length ? tags[0] : 'Uncategorized';
}

/** Groups already-filtered, already-sorted messages. Empty groups are omitted. */
export function groupMessages(
  messages: IEvergreenMessage[], mode: GroupMode, services: string[], tabDefs: ITabDef[]
): IGroup[] {
  const make = (key: string, label: string, list: IEvergreenMessage[]): IGroup =>
    ({ key, label, messages: list, majorCount: list.filter((m) => m.isMajor).length });

  if (mode === 'none') return messages.length ? [make('__all__', 'All updates', messages)] : [];

  const buckets = new Map<string, IEvergreenMessage[]>();
  const keyOf = mode === 'service' ? (m: IEvergreenMessage) => m.service : categoryOf;
  for (const m of messages) {
    const k = keyOf(m);
    const list = buckets.get(k);
    if (list) list.push(m); else buckets.set(k, [m]);
  }

  let order: string[];
  if (mode === 'service') {
    order = services.slice();
  } else {
    order = ['Urgent', 'Major update', 'User impact'];
    for (const t of tabDefs) if (t.label && order.indexOf(t.label) === -1) order.push(t.label);
  }
  // Anything not in the declared order (e.g. a service missing from services[]) goes next,
  // Uncategorized last.
  buckets.forEach((_v, k) => { if (order.indexOf(k) === -1 && k !== 'Uncategorized') order.push(k); });
  order.push('Uncategorized');

  const out: IGroup[] = [];
  const seen = new Set<string>();
  for (const k of order) {
    if (seen.has(k)) continue;
    seen.add(k);
    const list = buckets.get(k);
    if (list && list.length) out.push(make(k, mode === 'service' ? svcLabel(k) : k, list));
  }
  return out;
}

/** Per-tab and per-service counts across ALL messages (what the original page shows). */
export function facetCounts(messages: IEvergreenMessage[], tabDefs: ITabDef[], services: string[]):
  { tabs: Record<string, number>; services: Record<string, number> } {
  const tabs: Record<string, number> = {};
  for (const t of tabDefs) tabs[t.key] = messages.filter((m) => matchesTab(m, t.key)).length;
  const svc: Record<string, number> = {};
  for (const s of services) svc[s] = 0;
  for (const m of messages) for (const s of (m.services && m.services.length ? m.services : [m.service])) svc[s] = (svc[s] || 0) + 1;
  return { tabs, services: svc };
}
