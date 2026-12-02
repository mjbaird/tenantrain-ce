import * as React from 'react';
import type { ITabDef } from '../contract';
import {
  type GroupMode, type SortMode, type IFilters, GROUP_OPTIONS, SORT_OPTIONS, svcLabel, localDate
} from '../model';
import { Icon } from './Icon';
import type { IconName } from '../icons';

type PanelName = 'group' | 'sort' | 'dates' | 'categories' | 'services';

export interface IFilterRailProps {
  /** Phone layout: the rail slides in over the list. */
  mobileOpen: boolean;
  onMobileOpen: (v: boolean) => void;
  collapsed: boolean;
  onCollapse: (v: boolean) => void;
  group: GroupMode;
  onGroup: (g: GroupMode) => void;
  sort: SortMode;
  onSort: (s: SortMode) => void;
  filters: IFilters;
  onFilters: (f: IFilters) => void;
  onReset: () => void;
  tabDefs: ITabDef[];
  services: string[];
  counts: { tabs: Record<string, number>; services: Record<string, number> };
}

export const FilterRail: React.FC<IFilterRailProps> = (p) => {
  const [open, setOpen] = React.useState<PanelName | null>(null);
  const [pos, setPos] = React.useState<{ left: number; top: number; maxHeight: number; notch: number } | null>(null);
  const triggers = React.useRef<Partial<Record<PanelName, HTMLButtonElement | null>>>({});
  const panelRef = React.useRef<HTMLDivElement>(null);

  // Drop the fly-out down from its trigger as a viewport-fixed popover, clamped on screen.
  React.useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const t = triggers.current[open];
    const d = panelRef.current;
    if (!t || !d) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, pad = 8, gap = 9;
    const dw = d.offsetWidth || 340;
    const left = Math.max(pad, Math.min(Math.round(r.left + r.width / 2 - dw / 2), vw - dw - pad));
    const top = Math.round(r.bottom + gap);
    const notch = Math.max(left + 14, Math.min(r.left + r.width / 2, left + dw - 14)) - 6;
    setPos({ left, top, maxHeight: Math.max(160, vh - top - pad), notch });
  }, [open, p.collapsed]);

  React.useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e: MouseEvent): void => {
      const el = e.target as Element;
      if (el.closest && (el.closest('.filter-rail .drawer') || el.closest('.rail-flyout-trigger'))) return;
      setOpen(null);
    };
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setOpen(null); };
    const onMove = (): void => setOpen(null);
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('click', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onMove);
    };
  }, [open]);

  const toggleIn = (list: string[], v: string, on: boolean): string[] =>
    on ? (list.indexOf(v) === -1 ? [...list, v] : list) : list.filter((x) => x !== v);

  const trigger = (name: PanelName, icon: IconName, label: string, val?: string): React.ReactNode => (
    <button type="button" className={`rail-flyout-trigger${open === name ? ' drawer-open' : ''}`} title={label}
      aria-expanded={open === name} ref={(el) => { triggers.current[name] = el; }}
      onClick={() => setOpen(open === name ? null : name)}>
      <span className="rt-ico"><Icon name={icon} /></span>
      <span>{label}</span>
      {val !== undefined && <span className="rt-val">{val}</span>}
      <span className="caret-btn">{open === name ? '▾' : '▸'}</span>
    </button>
  );

  const header = (icon: IconName, title: string, actions?: { all?: () => void; clear?: () => void }): React.ReactNode => (
    <div className="app-drawer-header">
      <span><span className="hdr-ico"><Icon name={icon} /></span>{title}</span>
      {actions && (
        <span className="app-drawer-actions">
          {actions.all && <button type="button" className="facet-all" title="Select all" onClick={actions.all}>✓</button>}
          {actions.clear && <button type="button" className="facet-clear" title="Clear" onClick={actions.clear}>×</button>}
        </span>
      )}
    </div>
  );

  const radio = <T extends string>(opts: { value: T; label: string }[], value: T, set: (v: T) => void): React.ReactNode => (
    <div className="view-opts">
      {opts.map((o) => (
        <button key={o.value} type="button" className={`view-opt${o.value === value ? ' on' : ''}`}
          onClick={() => { set(o.value); setOpen(null); }}>
          <span className="vo-radio" />{o.label}
        </button>
      ))}
    </div>
  );

  const f = p.filters;
  const daysAgo = (n: number): string => { const d = new Date(); d.setDate(d.getDate() - n); return localDate(d.toISOString()); };
  const tabs = p.tabDefs.filter((t) => t.key !== 'all');
  const style: React.CSSProperties = pos
    ? { left: pos.left, top: pos.top, maxHeight: pos.maxHeight }
    : { left: -9999, top: 0, visibility: 'hidden' };

  let panel: React.ReactNode = null;
  switch (open) {
    case 'group':
      panel = <>{header('group', 'Group by')}{radio(GROUP_OPTIONS, p.group, p.onGroup)}</>;
      break;
    case 'sort':
      panel = <>{header('sort', 'Sort by')}{radio(SORT_OPTIONS, p.sort, p.onSort)}</>;
      break;
    case 'dates':
      panel = (
        <>
          {header('dates', 'Dates (last updated)', { clear: () => p.onFilters({ ...f, dateFrom: '', dateTo: '' }) })}
          <label className="filter-label">From <input className="date-input" type="date" value={f.dateFrom}
            onChange={(e) => p.onFilters({ ...f, dateFrom: e.target.value })} /></label>
          <label className="filter-label">To <input className="date-input" type="date" value={f.dateTo}
            onChange={(e) => p.onFilters({ ...f, dateTo: e.target.value })} /></label>
          <div className="rail-links">
            <button type="button" className="link-btn" onClick={() => p.onFilters({ ...f, dateFrom: daysAgo(7), dateTo: '' })}>Last 7 days</button>
            <button type="button" className="link-btn" onClick={() => p.onFilters({ ...f, dateFrom: daysAgo(30), dateTo: '' })}>Last 30 days</button>
            <button type="button" className="link-btn" onClick={() => p.onFilters({ ...f, dateFrom: '', dateTo: '' })}>Clear</button>
          </div>
        </>
      );
      break;
    case 'categories':
      panel = (
        <>
          {header('categories', 'Categories', {
            all: () => p.onFilters({ ...f, tabs: tabs.map((t) => t.key) }),
            clear: () => p.onFilters({ ...f, tabs: [] })
          })}
          <div className="app-drawer-chips">
            {tabs.map((t) => (
              <label key={t.key} className="app-chip">
                <input type="checkbox" checked={f.tabs.indexOf(t.key) !== -1}
                  onChange={(e) => p.onFilters({ ...f, tabs: toggleIn(f.tabs, t.key, e.target.checked) })} />
                <span>{t.label}</span><span className="chip-count">{p.counts.tabs[t.key] || 0}</span>
              </label>
            ))}
          </div>
        </>
      );
      break;
    case 'services':
      panel = (
        <>
          {header('services', 'Filter by service', {
            all: () => p.onFilters({ ...f, services: p.services.slice() }),
            clear: () => p.onFilters({ ...f, services: [] })
          })}
          <div className="app-drawer-chips">
            {p.services.map((s) => (
              <label key={s} className="app-chip">
                <input type="checkbox" checked={f.services.indexOf(s) !== -1}
                  onChange={(e) => p.onFilters({ ...f, services: toggleIn(f.services, s, e.target.checked) })} />
                <span title={s}>{svcLabel(s)}</span><span className="chip-count">{p.counts.services[s] || 0}</span>
              </label>
            ))}
          </div>
        </>
      );
      break;
    default:
      break;
  }

  const groupLabel = (GROUP_OPTIONS.filter((o) => o.value === p.group)[0] || GROUP_OPTIONS[0]).label;
  const sortLabel = (SORT_OPTIONS.filter((o) => o.value === p.sort)[0] || SORT_OPTIONS[0]).short;
  const n = (k: number): string | undefined => (k ? String(k) : undefined);

  const active = f.tabs.length + f.services.length + (f.dateFrom || f.dateTo ? 1 : 0) + (f.query.trim() ? 1 : 0);

  return (
    <>
    <button type="button" className={`filter-fab${active ? ' has-n' : ''}`} aria-label="Show filters"
      onClick={() => p.onMobileOpen(!p.mobileOpen)}>
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M3 5h14M6 10h8M9 15h2" />
      </svg>
      <span>Filters</span><span className="ff-n">{active}</span>
    </button>
    <div className={`rail-scrim${p.mobileOpen ? ' open' : ''}`} onClick={() => p.onMobileOpen(false)} />
    <aside className={`filter-rail${p.collapsed ? ' rail-collapsed' : ''}${p.mobileOpen ? ' rail-open' : ''}`} id="filterRail" aria-label="Filters">
      <div className="rail-chrome">
        <span className="rc-title">Filters</span>
        <button type="button" className="rail-collapse-btn" title={p.collapsed ? 'Expand filters' : 'Collapse filters'}
          aria-label={p.collapsed ? 'Expand filters' : 'Collapse filters'} onClick={() => p.onCollapse(!p.collapsed)}>
          <Icon name="collapse" />
        </button>
      </div>
      <div className="rail-scroll">
        <div className="rail-section rail-flyouts">
          {trigger('group', 'group', 'Group', groupLabel)}
          {trigger('sort', 'sort', 'Sort', sortLabel)}
        </div>
        <div className="rail-section rail-flyouts">
          {trigger('dates', 'dates', 'Dates', f.dateFrom || f.dateTo ? 'On' : undefined)}
          {trigger('categories', 'categories', 'Categories', n(f.tabs.length))}
          {trigger('services', 'services', 'Services', n(f.services.length))}
        </div>
      </div>
      {open && <div ref={panelRef} className="drawer app-drawer open" style={style} role="dialog">{panel}</div>}
      {open && pos && <div className="rail-notch show" style={{ left: pos.notch, top: pos.top - 6 }} />}
      <div className="rail-footer">
        <button type="button" className="reset-btn" title="Reset all filters" onClick={p.onReset}>
          <span className="rb-ico"><Icon name="reset" /></span><span className="rb-text">Reset filters</span>
        </button>
      </div>
    </aside>
    </>
  );
};
