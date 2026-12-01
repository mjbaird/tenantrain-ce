import * as React from 'react';
import { THEMES } from '../prefs';
import { Icon } from './Icon';

export interface IMastheadProps {
  query: string;
  onQuery: (q: string) => void;
  searchMeta: string;
  updatedLabel: string;
  theme: string;
  onTheme: (id: string) => void;
  dataUrl?: string;
  /** Extra control rendered before the gear (e.g. "Open full dashboard" in Copilot). */
  extraControl?: React.ReactNode;
  openLink?: (url: string) => void;
}

export const Masthead: React.FC<IMastheadProps> = (p) => {
  const [gearOpen, setGearOpen] = React.useState(false);
  const [lookOpen, setLookOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!gearOpen && !lookOpen) return undefined;
    const onDoc = (e: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) { setGearOpen(false); setLookOpen(false); }
    };
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setGearOpen(false); setLookOpen(false); } };
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); };
  }, [gearOpen, lookOpen]);

  const viaHost = (e: React.MouseEvent<HTMLAnchorElement>): void => {
    if (p.openLink) { e.preventDefault(); p.openLink(e.currentTarget.href); }
    setGearOpen(false);
  };

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="mast-mark">
          <Icon name="logo" />
          <span className="mast-divider" />
          <div className="mast-product">
            <span className="pulse" />
            <div className="mast-trigger static">
              <span className="mast-ico" aria-hidden="true"><Icon name="product" /></span>
              <span className="mast-name">Evergreen</span>
              <span className="mast-sub">M365 Message Center</span>
            </div>
          </div>
        </div>

        <div className="mast-search">
          <div id="searchBar" className="search-bar">
            <span className="search-icon">🔍</span>
            <input className="search-input" type="text" placeholder="Search messages..." autoComplete="off"
              aria-label="Search messages" value={p.query} onChange={(e) => p.onQuery(e.target.value)} />
            <span className="search-tail">
              <span id="searchMeta" className="search-meta">{p.searchMeta}</span>
              {p.query && (
                <button type="button" className="search-clear" title="Clear search" aria-label="Clear search"
                  onClick={() => p.onQuery('')}>×</button>
              )}
            </span>
          </div>
        </div>

        <div className="mast-right">
          <span className="byline"><span className="company" id="metaCompany">{p.updatedLabel}</span></span>
        </div>

        <div className="mast-controls">
          {p.extraControl}
          <div className={`gear-wrap${gearOpen ? ' open' : ''}`} ref={wrapRef}>
            <button type="button" className="gear-toggle" title="Settings" aria-haspopup="true" aria-expanded={gearOpen}
              onClick={() => { setLookOpen(false); setGearOpen(!gearOpen); }}>
              <Icon name="gear" />
            </button>
            <div className="gear-menu" role="menu" aria-label="Settings">
              <button type="button" className="gear-menu-item" role="menuitem"
                onClick={() => { setGearOpen(false); setLookOpen(true); }}>Change the look</button>
              {p.dataUrl && (
                <a className="gear-menu-item" role="menuitem" href={p.dataUrl} target="_blank" rel="noopener noreferrer" onClick={viaHost}>
                  Open data file
                </a>
              )}
              <a className="gear-menu-item" role="menuitem" href="https://github.com/mjbaird/tr-evergreen-community"
                target="_blank" rel="noopener noreferrer" onClick={viaHost}>About Evergreen CE</a>
            </div>
            {lookOpen && (
              <div className="lookmenu" role="menu" aria-label="Change the look">
                <div className="lm-h">Change the look</div>
                {THEMES.map((t) => (
                  <button key={t.id} type="button" className={`lookitem${t.id === p.theme ? ' on' : ''}`}
                    role="menuitemradio" aria-checked={t.id === p.theme} onClick={() => p.onTheme(t.id)}>
                    <span className="sw">{t.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
                    {t.name}
                    <span className="lm-check"><Icon name="check" /></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
