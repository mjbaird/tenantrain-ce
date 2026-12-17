import * as React from 'react';
import type { ILoadResult } from '../dataSource';
import { CONVENTION_PATH } from '../dataSource';
import {
  type IFilters, type GroupMode, type SortMode, EMPTY_FILTERS, categoryOf, facetCounts, groupMessages,
  matchesFilters, searchText, sortMessages
} from '../model';
import { isDarkTheme, prefs } from '../prefs';
import { ensureStyles } from '../styles';
import { DetailDrawer } from './DetailDrawer';
import { FilterRail } from './FilterRail';
import { Masthead } from './Masthead';
import { MessageGroup } from './MessageGroup';
import { fmtLong } from './format';
import { type IShareTarget, ShareMenu, Toast } from './ShareMenu';
import type { IEvergreenMessage } from '../contract';
import { parseDeepLink } from '../share';

export interface IEvergreenAppProps {
  load: ILoadResult;
  /** Theme when the user hasn't picked one (e.g. 'dark' when the host is dark). */
  defaultTheme?: string;
  /** Filters to start with (e.g. from a Copilot prompt). */
  initialFilters?: Partial<IFilters>;
  /** Message to open on start. */
  initialMessageId?: string;
  /** Extra masthead control (Copilot: "Open full dashboard"). */
  extraControl?: React.ReactNode;
  /** Page that shared links open (default: the current page). */
  shareBaseUrl?: string;
  /** Teams channel link; when set, the share menu offers "Share to Teams". */
  teamsChannelUrl?: string;
  /** Honour #mc=MC123456 in the page URL (default true). */
  readDeepLink?: boolean;
  /** Host link opener (Copilot: the bridge); default is a normal link / window.open. */
  openLink?: (url: string) => void;
  /** Called (debounced) with the messages currently shown. */
  onVisibleChange?: (visible: IEvergreenMessage[]) => void;
  /** Adds "Ask Copilot about this" to the detail drawer. */
  onAsk?: (m: IEvergreenMessage) => void;
  /** Called when the detail drawer opens on a message or closes (undefined). */
  onOpenChange?: (m: IEvergreenMessage | undefined) => void;
}

export const EvergreenApp: React.FC<IEvergreenAppProps> = ({ load, defaultTheme, initialFilters, initialMessageId, extraControl, shareBaseUrl, teamsChannelUrl, readDeepLink = true,
   openLink, onVisibleChange, onAsk, onOpenChange }) => {
  ensureStyles();
  const doc = load.doc;
  const messages = doc.messages;

  const [theme, setThemeState] = React.useState(() => prefs.theme(defaultTheme || 'light'));
  // A deep link (#mc=MC123456) narrows the view to that message and opens it, as on the dashboard.
  const linkedId = React.useMemo(() => {
    const id = readDeepLink && typeof window !== 'undefined' ? parseDeepLink(window.location.href) : undefined;
    return id && load.doc.messages.some((m) => m.id === id) ? id : undefined;
  }, [readDeepLink, load.doc]);
  const [filters, setFilters] = React.useState<IFilters>(() =>
    linkedId ? { ...EMPTY_FILTERS, query: linkedId } : { ...EMPTY_FILTERS, ...initialFilters });
  const [group, setGroupState] = React.useState<GroupMode>(() => prefs.group());
  const [sort, setSortState] = React.useState<SortMode>(() => prefs.sort());
  const [collapsed, setCollapsedState] = React.useState(() => prefs.railCollapsed());
  const [mobileRail, setMobileRail] = React.useState(false);

  // Keep fixed overlays (drawer, backdrops, phone rail) just under the masthead, which inside
  // SharePoint sits below the suite bar and site header and moves as the page scrolls.
  const rootRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    const measure = (): void => {
      frame = 0;
      const mast = root.querySelector('.masthead');
      if (!mast) return;
      const top = Math.max(0, Math.round(mast.getBoundingClientRect().bottom));
      root.style.setProperty('--evg-fixed-top', `${top}px`);
    };
    const schedule = (): void => { if (!frame) frame = window.requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
  const [openGroups, setOpenGroups] = React.useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = React.useState<string | undefined>(linkedId || initialMessageId);
  const [highlightId, setHighlightId] = React.useState<string | undefined>(linkedId);
  const [share, setShare] = React.useState<IShareTarget | undefined>();
  const [toastState, setToastState] = React.useState<{ text: string; show: boolean }>({ text: '', show: false });
  const toastTimer = React.useRef<number | undefined>();
  const toast = React.useCallback((text: string) => {
    setToastState({ text, show: true });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastState((t) => ({ ...t, show: false })), 1800);
  }, []);
  React.useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const openShare = React.useCallback((message: IEvergreenMessage, anchor: HTMLElement) =>
    setShare((cur) => (cur && cur.anchor === anchor ? undefined : { message, anchor })), []);
  const closeShare = React.useCallback(() => setShare(undefined), []);
  const baseUrl = shareBaseUrl || (typeof window !== 'undefined' ? window.location.href : '');

  // Follow deep links clicked while the page is already open.
  React.useEffect(() => {
    if (!readDeepLink) return undefined;
    const onHash = (): void => {
      const id = parseDeepLink(window.location.href);
      if (id && load.doc.messages.some((m) => m.id === id)) {
        setFilters({ ...EMPTY_FILTERS, query: id }); setSelectedId(id); setHighlightId(id);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [readDeepLink, load.doc]);

  // "New since your last visit", computed once per data file.
  const newIdsRef = React.useRef<{ key: string; ids: Set<string> } | null>(null);
  const storeKey = load.url || 'sample';
  if (!newIdsRef.current || newIdsRef.current.key !== storeKey) {
    newIdsRef.current = { key: storeKey, ids: prefs.takeNewIds(messages.map((m) => m.id), storeKey) };
  }
  const newIds = newIdsRef.current.ids;

  const haystacks = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const m of messages) map.set(m.id, searchText(m));
    return map;
  }, [messages]);
  const counts = React.useMemo(() => facetCounts(messages, doc.tabDefs, doc.services), [messages, doc.tabDefs, doc.services]);

  const visible = React.useMemo(
    () => sortMessages(messages.filter((m) => matchesFilters(m, filters, haystacks.get(m.id))), sort),
    [messages, filters, haystacks, sort]);
  React.useEffect(() => {
    if (!onVisibleChange) return undefined;
    const t = window.setTimeout(() => onVisibleChange(visible), 600);
    return () => window.clearTimeout(t);
  }, [visible, onVisibleChange]);

  const groups = React.useMemo(() => groupMessages(visible, group, doc.services, doc.tabDefs), [visible, group, doc.services, doc.tabDefs]);

  const selected = selectedId ? messages.filter((m) => m.id === selectedId)[0] : undefined;
  React.useEffect(() => { if (onOpenChange) onOpenChange(selected); }, [selected, onOpenChange]);
  // Opening a message (a click, a deep link, Copilot) opens its group, so the row is there
  // behind the drawer and after it closes.
  React.useEffect(() => {
    if (!selected || group === 'none') return;
    const key = group === 'service' ? selected.service : categoryOf(selected);
    setOpenGroups((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, [selected, group]);
  const close = React.useCallback(() => setSelectedId(undefined), []);
  const openMsg = React.useCallback((id: string) => setSelectedId(id), []);

  const setTheme = (id: string): void => { setThemeState(id); prefs.setTheme(id); };
  const setGroup = (g: GroupMode): void => { setGroupState(g); prefs.setGroup(g); };
  const setSort = (s: SortMode): void => { setSortState(s); prefs.setSort(s); };
  const setCollapsed = (v: boolean): void => { setCollapsedState(v); prefs.setRailCollapsed(v); };
  const toggleGroup = React.useCallback((key: string) => setOpenGroups((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  }), []);

  const shownServices = new Set<string>();
  visible.forEach((m) => shownServices.add(m.service));
  const shownMajor = visible.filter((m) => m.isMajor).length;
  // Groups start collapsed, also when a search, filter or Copilot prompt narrows the list:
  // the headers and their counts show where the matches are. A click opens one.
  const isOpen = (key: string): boolean => openGroups.has(key);

  return (
    <div ref={rootRef} className={`evg-ce${isDarkTheme(theme) ? ' is-dark' : ''}`} data-theme={theme}>
      <Masthead query={filters.query} onQuery={(q) => setFilters({ ...filters, query: q })}
        searchMeta={filters.query ? `${visible.length} of ${messages.length}` : ''}
        updatedLabel={doc.meta.generated ? `Updated ${fmtLong(doc.meta.generated)}` : ''}
        theme={theme} onTheme={setTheme} dataUrl={load.url} extraControl={extraControl} openLink={openLink} />

      <div className="layout">
        <FilterRail mobileOpen={mobileRail} onMobileOpen={setMobileRail} collapsed={collapsed} onCollapse={setCollapsed} group={group} onGroup={setGroup} sort={sort} onSort={setSort}
          filters={filters} onFilters={setFilters} onReset={() => setFilters(EMPTY_FILTERS)}
          tabDefs={doc.tabDefs} services={doc.services} counts={counts} />

        <div className="main-content">
          {load.source === 'sample' && (
            <div className="evg-notice" role="status">
              <b>Showing sample data.</b> No Evergreen data file was found at <code>{CONVENTION_PATH}</code>
              {' '}— run <code>Publish-Evergreen.ps1 -Install</code>, or set the data file URL in the web part settings.
              {load.problems.length > 0 && (
                <details><summary>Details</summary>{load.problems.map((pr) => <div key={pr}>{pr}</div>)}</details>
              )}
            </div>
          )}

          <div className="summary">
            <span className="summary-text">
              <b>{messages.length}</b> Total messages in report · Showing <b>{visible.length}</b> messages across{' '}
              {shownServices.size} services · <b>{shownMajor}</b> Major updates
              {doc.meta.sample && <span className="evg-sample-badge">Sample data</span>}
            </span>
          </div>

          <div id="servicesRoot">
            {groups.map((g) => (
              <MessageGroup key={`${group}:${g.key}`} group={g} headerless={group === 'none'} open={isOpen(g.key)}
                onToggle={toggleGroup} newIds={newIds} onOpen={openMsg} onShare={openShare} highlightId={highlightId} />
            ))}
            {groups.length === 0 && <div className="evg-empty">No messages match these filters.</div>}
          </div>

          <footer className="evg-footer">
            Evergreen · TenantRain CE · {doc.meta.totalMessages} messages from the last {doc.meta.daysBack} days
          </footer>
        </div>
      </div>

      {selected && <DetailDrawer message={selected} onClose={close} onShare={openShare} openLink={openLink} onAsk={onAsk} />}
      {share && <ShareMenu target={share} shareBaseUrl={baseUrl} teamsChannelUrl={teamsChannelUrl} onClose={closeShare} toast={toast} openLink={openLink} />}
      <Toast text={toastState.text} show={toastState.show} />
    </div>
  );
};
