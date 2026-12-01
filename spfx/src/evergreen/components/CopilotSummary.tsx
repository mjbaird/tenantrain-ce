import * as React from 'react';
import type { ILoadResult } from '../dataSource';
import type { IEvergreenMessage } from '../contract';
import { type IFilters, matchesFilters, matchesTab, sortMessages, svcLabel } from '../model';
import { isDarkTheme, prefs } from '../prefs';
import { ensureStyles } from '../styles';
import { fmtDate, fmtLong } from './format';

export interface ICopilotSummaryProps {
  load: ILoadResult | undefined;
  filters: IFilters;
  /** Human-readable descriptions of the active filters (chips). */
  chips: string[];
  defaultTheme: string;
  canExpand: boolean;
  /** Expand to the full dashboard, optionally opening one message. */
  onExpand: (messageId?: string) => void;
}

const TOP = 5;
const DAY = 86400000;

/** The compact card Copilot shows inline: what matches the prompt, at a glance. */
export const CopilotSummary: React.FC<ICopilotSummaryProps> = ({ load, filters, chips, defaultTheme, canExpand, onExpand }) => {
  ensureStyles();
  const theme = prefs.theme(defaultTheme);
  const shell = (body: React.ReactNode): React.ReactElement => (
    <div className={`evg-ce evg-cc-host${isDarkTheme(theme) ? ' is-dark' : ''}`} data-theme={theme}>
      <div className="evg-cc">{body}</div>
    </div>
  );

  if (!load) {
    return shell(<div className="evg-cc-loading" role="status">Loading Message Center…</div>);
  }

  const all = load.doc.messages;
  const shown = sortMessages(all.filter((m) => matchesFilters(m, filters)), filters.tabs.indexOf('critical-high') !== -1 ? 'action' : 'newest');
  const now = Date.now();
  const actSoon = shown.filter((m) => {
    const t = m.actionRequired ? Date.parse(m.actionRequired) : NaN;
    return !isNaN(t) && t >= now - DAY && t <= now + 30 * DAY;
  }).length;
  const kpis: { label: string; value: number }[] = [
    { label: 'Messages', value: shown.length },
    { label: 'Major', value: shown.filter((m) => m.isMajor).length },
    { label: 'Urgent', value: shown.filter((m) => matchesTab(m, 'critical-high')).length },
    { label: 'Act within 30 days', value: actSoon }
  ];
  const row = (m: IEvergreenMessage): React.ReactNode => (
    <li key={m.id}>
      <button type="button" className="evg-cc-item" onClick={() => onExpand(m.id)} disabled={!canExpand}
        title={canExpand ? 'Open in the full dashboard' : m.title}>
        <span className="evg-cc-id">{m.id}</span>
        <span className="evg-cc-text">
          <span className="evg-cc-ttl">{m.isMajor && <span className="badge b-major">MAJOR</span>} {m.title}</span>
          <span className="evg-cc-meta">
            {svcLabel(m.service)} · {m.actionRequired
              ? <span className="mc-act">Act by {fmtDate(m.actionRequired)}</span>
              : <>Updated {fmtDate(m.lastModified)}</>}
          </span>
        </span>
      </button>
    </li>
  );

  return shell(
    <>
      <div className="evg-cc-head">
        <span className="evg-cc-title">Evergreen</span>
        <span className="evg-cc-sub">Microsoft 365 Message Center{load.doc.meta.generated ? ` · updated ${fmtLong(load.doc.meta.generated)}` : ''}</span>
      </div>
      {load.source === 'sample' && (
        <div className="evg-notice evg-cc-notice">
          <b>Sample data.</b> Evergreen isn&rsquo;t set up in this tenant yet (run <code>Publish-Evergreen.ps1 -Install</code>).
        </div>
      )}
      {chips.length > 0 && <div className="evg-cc-chips">{chips.map((c) => <span key={c} className="svc-tag">{c}</span>)}</div>}
      <div className="evg-cc-kpis">
        {kpis.map((k) => <div key={k.label} className="evg-cc-kpi"><b>{k.value}</b><span>{k.label}</span></div>)}
      </div>
      {shown.length > 0
        ? <ul className="evg-cc-list">{shown.slice(0, TOP).map(row)}</ul>
        : <div className="evg-empty">No messages match.</div>}
      <div className="evg-cc-foot">
        <span>{shown.length > TOP ? `Top ${TOP} of ${shown.length}` : `${shown.length} of ${all.length} messages`}</span>
        {canExpand && <button type="button" className="evg-cc-open" onClick={() => onExpand()}>⤢ Open full dashboard</button>}
      </div>
    </>
  );
};
