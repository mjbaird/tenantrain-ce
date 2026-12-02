import * as React from 'react';
import type { IEvergreenMessage } from '../contract';
import { sanitizeBody } from '../sanitize';
import { Badges, ServiceTags } from './Badges';
import { Icon } from './Icon';
import { fmtDate } from './format';

export interface IDetailDrawerProps {
  message: IEvergreenMessage;
  onClose: () => void;
  onShare: (m: IEvergreenMessage, anchor: HTMLElement) => void;
  openLink?: (url: string) => void;
  onAsk?: (m: IEvergreenMessage) => void;
}

export const DetailDrawer: React.FC<IDetailDrawerProps> = ({ message: m, onClose, onShare, openLink, onAsk }) => {
  // When the host opens links (Copilot), route every link in the drawer through it.
  const onLinkClick = (e: React.MouseEvent): void => {
    if (!openLink) return;
    const a = (e.target as Element).closest ? (e.target as Element).closest('a[href]') : null;
    const href = a ? a.getAttribute('href') || '' : '';
    if (/^(https:|mailto:)/i.test(href)) { e.preventDefault(); openLink(href); }
  };
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const body = React.useMemo(() => sanitizeBody(m.body), [m.body]);
  React.useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [m.id, onClose]);

  const sev = String(m.severity || 'normal');
  return (
    <>
      <div className="mc-drawer-scrim" onClick={onClose} />
      <aside id="mcDrawer" className="mc-drawer open" role="dialog" aria-modal="true" aria-labelledby="mcdTitle">
        <div className="mc-drawer-head">
          <div className="mcd-h">
            <div className="mcd-id">{m.id}</div>
            <h2 className="mcd-title" id="mcdTitle">{m.title}</h2>
          </div>
          <button type="button" className="mcd-kebab" title="Share this update" aria-label="Share this update"
            aria-haspopup="true" aria-expanded="false" onClick={(e) => onShare(m, e.currentTarget)}>
            <Icon name="kebab" />
          </button>
          <button ref={closeRef} type="button" className="mcd-close" title="Close" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="mc-drawer-body" onClick={onLinkClick}>
          <div className="mcd-slot">
            <div className="detail open">
              <div className="mc-header">
                <span className="mc-number">{m.id}</span>
                <span className="mc-severity">Severity: {sev.charAt(0).toUpperCase() + sev.slice(1)}</span>
                <span className="mc-dates">
                  <span>Published <b>{fmtDate(m.start)}</b></span>
                  <span>Updated <b>{fmtDate(m.lastModified)}</b></span>
                  {m.actionRequired && <span className="mc-act">Act by <b>{fmtDate(m.actionRequired)}</b></span>}
                </span>
                <ServiceTags services={m.services && m.services.length ? m.services : [m.service]} />
                <Badges tags={m.tags} isMajor={m.isMajor} />
              </div>
              {m.url && /^https:\/\//i.test(m.url) && (
                <a className="mcd-open" href={m.url} target="_blank" rel="noopener noreferrer">
                  Open in the Microsoft 365 admin center ↗
                </a>
              )}
              {onAsk && (
                <button type="button" className="mcd-ask" onClick={() => onAsk(m)}>
                  ✦ Ask Copilot about this
                </button>
              )}
              <div className="body" dangerouslySetInnerHTML={{ __html: body || '<em>No description available.</em>' }} />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
