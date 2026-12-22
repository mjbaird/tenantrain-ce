// Sharing, ported from the TenantRain Evergreen dashboard's per-message share menu:
// copy link (deep link back to this page), copy summary (rich HTML that pastes cleanly
// into Teams/Outlook), copy the Admin Center link, share to a Teams channel, and email.
// The list-backed actions (chat with assignees, admin-call agenda) are suite-only.

import type { IEvergreenMessage } from './contract';
import { htmlToText, localDate } from './model';

const DEEP_LINK_RE = /[?#&]mc=(MC\d+)/i;

/**
 * Query parameters added to every link back to the dashboard page. env=WebView opens the page
 * without SharePoint's suite bar and site header (the view SharePoint uses for embedded pages).
 * Not documented by Microsoft for this use - if it ever stops working, remove it here.
 */
export const DASHBOARD_LINK_PARAMS: Readonly<Record<string, string>> = { env: 'WebView' };

/** Where "Share to Teams" may go: Teams itself (commercial, the new domain, GCC High, DoD). */
const TEAMS_ORIGINS: readonly string[] = [
  'https://teams.microsoft.com', 'https://teams.cloud.microsoft', 'https://gov.teams.microsoft.us', 'https://dod.teams.microsoft.us'
];

/**
 * The Teams channel link rebuilt on a known Teams origin, or undefined if it isn't a Teams link.
 * The setting is typed in by a page editor, so "Share to Teams" can't be pointed at another site.
 */
export function teamsLink(url: string | undefined): string | undefined {
  let u: URL;
  try { u = new URL(String(url || '')); } catch { return undefined; }
  const origin = TEAMS_ORIGINS.filter((o) => o === u.origin.toLowerCase())[0];
  return origin ? origin + u.pathname + u.search + u.hash : undefined;
}

/** Link back to this dashboard, opened on one message: <base>?env=WebView#mc=MC123456. */
export function deepLink(id: string, baseUrl: string): string {
  let base = baseUrl.replace(/#.*$/, '');
  try {
    const u = new URL(base);
    Object.keys(DASHBOARD_LINK_PARAMS).forEach((k) => u.searchParams.set(k, DASHBOARD_LINK_PARAMS[k]));
    base = u.toString();
  } catch {
    // Not an absolute URL (shouldn't happen): link without the extra parameters.
  }
  return base + '#mc=' + encodeURIComponent(id);
}

/** The MC id in a deep link (?mc= or #mc=), upper-cased; undefined if none. */
export function parseDeepLink(href: string): string | undefined {
  const m = DEEP_LINK_RE.exec(href || '');
  return m ? m[1].toUpperCase() : undefined;
}

/** "MC123 | Title | (Teams) (Exchange Online)" - the bold first line of a copied summary. */
export function summaryHeader(m: IEvergreenMessage, label: (s: string) => string): string {
  const svcs = (m.services && m.services.length ? m.services : [m.service]).filter(Boolean);
  return [m.id, m.title, svcs.map((s) => `(${label(s)})`).join(' ')].filter(Boolean).join(' | ');
}

/** mailto: link with the same subject/body layout as the dashboard. */
export function emailHref(m: IEvergreenMessage, link: string): string {
  return 'mailto:?' + emailQuery(m, link);
}

/** The subject=...&body=... part of the email link, already URL-encoded. */
export function emailQuery(m: IEvergreenMessage, link: string): string {
  const svc = (m.services && m.services.length ? m.services : [m.service]).filter(Boolean).join(', ');
  const lines: string[] = [`[${m.id}] ${m.title || ''}`];
  if (svc) lines.push(`Service: ${svc}`);
  if (m.severity) lines.push(`Severity: ${m.severity}`);
  if (m.start) lines.push(`Published: ${localDate(m.start)}`);
  if (m.lastModified) lines.push(`Last updated: ${localDate(m.lastModified)}`);
  if (m.actionRequired) lines.push(`Action required by: ${localDate(m.actionRequired)}`);
  lines.push('');
  let body = htmlToText(m.body);
  if (body.length > 600) body = body.slice(0, 600).trim() + '...';
  if (body) lines.push(body, '');
  lines.push(`View on dashboard: ${link}`);
  if (m.url) lines.push(`Open in Admin Center: ${m.url}`);
  return 'subject=' + encodeURIComponent(`[${m.id}] ${m.title || ''}`) + '&body=' + encodeURIComponent(lines.join('\n'));
}

/**
 * Message Center bodies sometimes put a <p><img> directly inside a <ul>/<ol>. Browsers render
 * it, but Teams' paste sanitizer drops anything that isn't a valid list child - so the image
 * vanishes. Move stray children into the preceding <li> (or wrap them in an unbulleted <li>).
 */
export function fixListChildren(root: ParentNode): void {
  root.querySelectorAll('ul, ol').forEach((list) => {
    let lastLi: Element | undefined;
    let child = list.firstElementChild;
    while (child) {
      const next = child.nextElementSibling;
      const tag = child.tagName.toLowerCase();
      if (tag === 'li') {
        lastLi = child;
      } else if (tag !== 'ul' && tag !== 'ol') {
        if (!lastLi) {
          const wrap = list.ownerDocument.createElement('li');
          wrap.style.listStyle = 'none';
          list.insertBefore(wrap, child);
          lastLi = wrap;
        }
        lastLi.appendChild(child);
      }
      child = next;
    }
  });
}

/** Copies plain text. Resolves true on success. */
export async function copyText(text: string, doc: Document = document): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to execCommand */ }
  const ta = doc.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  doc.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = doc.execCommand('copy'); } catch { ok = false; }
  doc.body.removeChild(ta);
  return ok;
}

/**
 * Copies rich content by selecting an off-screen copy and running the copy command,
 * synchronously - so a caller can open a Teams window on the same click without a pop-up
 * blocker stepping in. `html` must already be sanitized.
 */
export function copyRichSync(html: string, doc: Document = document): boolean {
  const temp = doc.createElement('div');
  temp.style.cssText = 'position:fixed;left:-99999px;top:0;width:800px;white-space:normal';
  temp.innerHTML = html;
  fixListChildren(temp);
  doc.body.appendChild(temp);
  const sel = doc.getSelection();
  const saved = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : undefined;
  const range = doc.createRange();
  range.selectNodeContents(temp);
  sel?.removeAllRanges();
  sel?.addRange(range);
  let ok = false;
  try { ok = doc.execCommand('copy'); } catch { ok = false; }
  sel?.removeAllRanges();
  if (saved) sel?.addRange(saved);
  doc.body.removeChild(temp);
  return ok;
}

const esc = (s: string): string =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The rich summary: bold header line, the (sanitized) body, and a link back to the dashboard. */
export function summaryHtml(header: string, safeBodyHtml: string, link: string): string {
  return `<p><b>${esc(header)}</b></p>${safeBodyHtml}<p><a href="${esc(link)}">View on dashboard</a></p>`;
}
