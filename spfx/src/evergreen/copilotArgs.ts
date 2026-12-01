// Maps Copilot tool arguments (what the model fills in from a prompt like "Teams retirements
// in the last month") onto dashboard filters. Pure and unit tested; the zod schema that
// describes these arguments to Copilot lives with the Copilot component.

import { type IFilters, EMPTY_FILTERS, localDate, svcLabel } from './model';

/** Model-friendly category names -> tabDefs keys (docs/data-contract.md). */
export const CATEGORY_KEYS: Record<string, string> = {
  'urgent': 'critical-high',
  'major': 'major',
  'admin-impact': 'admin impact',
  'user-impact': 'user impact',
  'new-feature': 'new feature',
  'retirement': 'retirement',
  'updated': 'updated message',
  'plan-for-change': 'plan for change',
  'prevent-or-fix': 'prevent/fix issue',
  'stay-informed': 'stay informed'
};

export const CATEGORY_NAMES: string[] = Object.keys(CATEGORY_KEYS);

export interface IToolArgs {
  search?: string;
  services?: readonly string[];
  categories?: readonly string[];
  updatedWithinDays?: number;
  messageId?: string;
}

const norm = (s: string): string => svcLabel(String(s || '')).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Resolves loosely named services ("Teams", "exchange", "SharePoint") to the exact names in
 * the data file. Exact matches (full name or label without "Microsoft ") win; otherwise any
 * service whose name contains the request (3+ characters) matches.
 */
export function resolveServices(requested: readonly string[], available: readonly string[]):
  { matched: string[]; unmatched: string[] } {
  const matched: string[] = [];
  const unmatched: string[] = [];
  for (const raw of requested || []) {
    const r = norm(raw);
    if (!r) continue;
    let hits = available.filter((s) => norm(s) === r || s.toLowerCase() === String(raw).toLowerCase().trim());
    if (!hits.length && r.length >= 3) hits = available.filter((s) => norm(s).indexOf(r) !== -1);
    if (hits.length) hits.forEach((h) => { if (matched.indexOf(h) === -1) matched.push(h); });
    else unmatched.push(String(raw).trim());
  }
  return { matched, unmatched };
}

export interface IArgFilters {
  filters: IFilters;
  messageId?: string;
  /** Requested services that matched nothing; their words were added to the search instead. */
  unmatchedServices: string[];
}

export function filtersFromArgs(args: IToolArgs | undefined, services: readonly string[], now: Date = new Date()): IArgFilters {
  const a = args || {};
  const svc = resolveServices(a.services || [], services);
  const tabs = (a.categories || [])
    .map((c) => CATEGORY_KEYS[String(c).toLowerCase()])
    .filter((k, i, arr): k is string => !!k && arr.indexOf(k) === i);
  const words = [String(a.search || '').trim(), ...svc.unmatched].filter(Boolean).join(' ').slice(0, 200);
  let dateFrom = '';
  const days = Number(a.updatedWithinDays);
  if (isFinite(days) && days >= 1) {
    const d = new Date(now.getTime());
    d.setDate(d.getDate() - Math.min(Math.floor(days), 3650));
    dateFrom = localDate(d.toISOString());
  }
  const id = String(a.messageId || '').trim().toUpperCase();
  return {
    filters: { ...EMPTY_FILTERS, tabs, services: svc.matched, query: words, dateFrom },
    messageId: /^MC\d+$/.test(id) ? id : undefined,
    unmatchedServices: svc.unmatched
  };
}
