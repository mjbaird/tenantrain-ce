import { PORTED_CSS } from './portedCss';

// CE-only additions on top of the ported dashboard styles.
const EXTRA_CSS: string = `
.evg-ce { position: relative; background: var(--bg); min-height: 100%; }
.evg-ce *, .evg-ce *::before, .evg-ce *::after { box-sizing: border-box; }
.evg-ce .mast-trigger.static { cursor: default; }
.evg-ce .mast-trigger.static:hover { background: none; }
.evg-ce .evg-notice { margin: 0 0 12px; padding: 10px 14px; border-radius: var(--r-card); border: 1px solid var(--accent-line);
  background: var(--accent-soft); color: var(--ink); font-size: .84rem; line-height: 1.45; }
.evg-ce .evg-notice b { font-weight: 600; }
.evg-ce .evg-notice details { margin-top: 4px; color: var(--ink-2); font-size: .78rem; }
.evg-ce .evg-notice code { font-family: var(--mono); font-size: .78rem; }
.evg-ce .evg-sample-badge { display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 999px; font-size: .68rem;
  font-weight: 700; letter-spacing: .06em; text-transform: uppercase; background: var(--warn); color: var(--card); vertical-align: 1px; }
.evg-ce .evg-empty { padding: 40px 12px; text-align: center; color: var(--ink-3); }
.evg-ce .evg-footer { margin: 28px 0 8px; font-size: .74rem; color: var(--ink-3); text-align: center; }
.evg-ce .evg-footer a { color: inherit; }
.evg-ce .mcd-open { display: inline-flex; align-items: center; gap: 6px; margin: 0 0 14px; font-size: .84rem; color: var(--accent); text-decoration: none; font-weight: 500; }
.evg-ce .mcd-open:hover { text-decoration: underline; }
.evg-ce .mc-act { color: var(--risk); font-weight: 600; }
.evg-ce .mc-drawer-scrim { position: fixed; inset: 0; background: rgba(8,15,30,.35); z-index: 150; }
.evg-ce .detail .body img { max-width: 100%; height: auto; }
.evg-ce .row-side .mc-act { font-size: .74rem; white-space: nowrap; }
/* Message-body tables: the dashboard's global table rules, scoped to the drawer. */
.evg-ce .detail .body table { border-collapse: collapse; width: auto; max-width: 100%; margin: 4px 0 12px; font-size: 13px; display: block; overflow-x: auto; }
.evg-ce .detail .body th { background: var(--navy); color: var(--white); text-align: left; padding: 9px 10px; border-bottom: 2px solid var(--conf-blue);
  font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.evg-ce .detail .body td { padding: 9px 10px; border-bottom: 1px solid var(--gray-mid); vertical-align: top; color: var(--ink); }
.evg-ce.is-dark .detail .body th { background: #060d1c; color: #fb923c; }
.evg-ce.is-dark .detail .body td { border-bottom-color: #1a2d3d; }
.evg-ce .detail .body { overflow-wrap: anywhere; }
`;

const STYLE_ID = 'evergreen-ce-styles';

/** Injects the stylesheet once per document. */
export function ensureStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = PORTED_CSS + EXTRA_CSS;
  doc.head.appendChild(el);
}
