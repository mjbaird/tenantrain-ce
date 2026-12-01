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
/* Fixed overlays start under the Evergreen masthead wherever it is on screen. The dashboard
   assumed the masthead sits at the top of the window; inside SharePoint the suite bar and site
   header sit above it. --evg-fixed-top is measured live by EvergreenApp; --mast-h stays the
   masthead's own height (used by the sticky rail). */
.evg-ce .mc-drawer { top: var(--evg-fixed-top, var(--mast-h)); height: calc(100% - var(--evg-fixed-top, var(--mast-h))); }
.evg-ce .mc-scrim { inset: var(--evg-fixed-top, var(--mast-h)) 0 0 0; }
@media (max-width: 900px) {
  .evg-ce .layout .filter-rail { top: var(--evg-fixed-top, var(--mast-h)); max-height: calc(100% - var(--evg-fixed-top, var(--mast-h))); }
  .evg-ce .rail-scrim.open { inset: var(--evg-fixed-top, var(--mast-h)) 0 0 0; }
}
.evg-ce .detail .body img { max-width: 100%; height: auto; }
.evg-ce .row-side .mc-act { font-size: .74rem; white-space: nowrap; }
/* Message-body tables: the dashboard's global table rules, scoped to the drawer. */
.evg-ce .detail .body table { border-collapse: collapse; width: auto; max-width: 100%; margin: 4px 0 12px; font-size: 13px; display: block; overflow-x: auto; }
.evg-ce .detail .body th { background: var(--navy); color: var(--white); text-align: left; padding: 9px 10px; border-bottom: 2px solid var(--conf-blue);
  font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.evg-ce .detail .body td { padding: 9px 10px; border-bottom: 1px solid var(--gray-mid); vertical-align: top; color: var(--ink); }
.evg-ce.is-dark .detail .body th { background: #060d1c; color: #fb923c; }
.evg-ce.is-dark .detail .body td { border-bottom-color: #1a2d3d; }
/* Detail drawer: "Ask Copilot about this" (Copilot host only). */
.evg-ce .mcd-ask { display: inline-flex; align-items: center; gap: 6px; margin: 0 0 14px 16px; padding: 5px 12px; border-radius: 999px;
  border: 1px solid var(--accent-line); background: var(--accent-soft); color: var(--accent); font: inherit; font-size: .82rem; font-weight: 600; cursor: pointer; }
.evg-ce .mcd-ask:hover { background: var(--accent); color: var(--accent-ink); }
/* Copilot inline card. */
.evg-ce.evg-cc-host { min-height: 0; background: transparent; padding: 4px; }
.evg-ce .evg-cc { background: var(--card); border: 1px solid var(--line); border-radius: var(--r-card); box-shadow: var(--sh-sm); padding: 14px 16px; }
.evg-ce .evg-cc-loading { padding: 18px 4px; color: var(--ink-3); font-size: .88rem; }
.evg-ce .evg-cc-head { display: flex; flex-direction: column; gap: 2px; margin-bottom: 10px; }
.evg-ce .evg-cc-title { font-size: 1.02rem; font-weight: 700; color: var(--ink); }
.evg-ce .evg-cc-sub { font-size: .76rem; color: var(--ink-3); }
.evg-ce .evg-cc-notice { margin-bottom: 10px; padding: 7px 10px; font-size: .78rem; }
.evg-ce .evg-cc-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.evg-ce .evg-cc-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.evg-ce .evg-cc-kpi { background: var(--bg); border: 1px solid var(--line); border-radius: var(--r-ctrl); padding: 8px 10px; display: flex; flex-direction: column; }
.evg-ce .evg-cc-kpi b { font-size: 1.25rem; line-height: 1.2; color: var(--ink); font-variant-numeric: tabular-nums; }
.evg-ce .evg-cc-kpi span { font-size: .7rem; color: var(--ink-3); }
.evg-ce .evg-cc-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
.evg-ce .evg-cc-list li { border-bottom: 1px solid var(--line); }
.evg-ce .evg-cc-item { display: flex; gap: 10px; align-items: baseline; width: 100%; padding: 8px 2px; border: 0; background: none; text-align: left; font: inherit; color: inherit; cursor: pointer; }
.evg-ce .evg-cc-item:disabled { cursor: default; }
.evg-ce .evg-cc-item:hover:not(:disabled) .evg-cc-ttl { color: var(--accent); }
.evg-ce .evg-cc-id { font-family: var(--mono); font-size: .72rem; color: var(--ink-3); flex: none; }
.evg-ce .evg-cc-text { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
.evg-ce .evg-cc-ttl { font-size: .86rem; font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.evg-ce .evg-cc-ttl .badge { vertical-align: 1px; margin-right: 2px; }
.evg-ce .evg-cc-meta { font-size: .74rem; color: var(--ink-2); }
.evg-ce .evg-cc-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; font-size: .76rem; color: var(--ink-3); }
.evg-ce .evg-cc-open { border: 1px solid var(--accent); background: var(--accent); color: var(--accent-ink); border-radius: var(--r-ctrl); padding: 6px 12px; font: inherit; font-size: .8rem; font-weight: 600; cursor: pointer; }
.evg-ce .evg-cc-open:hover { background: var(--accent-2); }
@media (max-width: 420px) { .evg-ce .evg-cc-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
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
