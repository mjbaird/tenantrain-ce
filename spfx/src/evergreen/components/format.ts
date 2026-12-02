import { localDate } from '../model';
import type { JsonDate } from '../contract';

/** YYYY-MM-DD in local time, or an em dash. */
export const fmtDate = (iso: JsonDate | undefined): string => localDate(iso) || '—';

/** "Nov 30, 2026" for the masthead. */
export function fmtLong(iso: JsonDate | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Badge colour class for a tag (same mapping as the TenantRain dashboard). */
export function badgeClass(tag: string): string {
  const s = String(tag || '').toLowerCase();
  if (/admin/.test(s)) return 'b-admin';
  if (/user impact|user experience|new look|redesign/.test(s)) return 'b-ux';
  if (/new feature|feature update/.test(s)) return 'b-feat';
  if (/retire|deprecat|sunset/.test(s)) return 'b-retire';
  if (/updated/.test(s)) return 'b-update';
  if (/plan for change/.test(s)) return 'b-plan';
  if (/prevent|fix issue/.test(s)) return 'b-fix';
  if (/stay informed/.test(s)) return 'b-info';
  return 'b-other';
}
