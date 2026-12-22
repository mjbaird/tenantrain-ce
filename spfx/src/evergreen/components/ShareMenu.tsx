import * as React from 'react';
import type { IEvergreenMessage } from '../contract';
import { svcLabel } from '../model';
import { sanitizeBody } from '../sanitize';
import { copyRichSync, copyText, deepLink, emailQuery, summaryHeader, summaryHtml, teamsLink } from '../share';
import { Icon } from './Icon';
import type { IconName } from '../icons';

export interface IShareTarget { message: IEvergreenMessage; anchor: HTMLElement; }

export interface IShareMenuProps {
  target: IShareTarget;
  /** Page the deep links point to. */
  shareBaseUrl: string;
  /** Optional Teams channel link; enables "Share to Teams". */
  teamsChannelUrl?: string;
  onClose: () => void;
  toast: (text: string) => void;
  openLink?: (url: string) => void;
}

export const ShareMenu: React.FC<IShareMenuProps> = ({ target, shareBaseUrl, teamsChannelUrl, onClose, toast, openLink }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | undefined>();
  const m = target.message;
  const link = deepLink(m.id, shareBaseUrl);
  const teamsUrl = teamsLink(teamsChannelUrl);

  // Fixed-position popover under (or above) its button; follows the button when the page
  // scrolls and closes once the button leaves the screen.
  const place = React.useCallback((): boolean => {
    const r = target.anchor.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return false;
    const w = ref.current ? ref.current.offsetWidth : 200;
    const h = ref.current ? ref.current.offsetHeight : 220;
    const below = r.bottom + 6 + h <= window.innerHeight - 8;
    setPos({ top: below ? r.bottom + 6 : Math.max(8, r.top - 6 - h), left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) });
    return true;
  }, [target]);

  React.useLayoutEffect(() => {
    place();
    target.anchor.setAttribute('aria-expanded', 'true');
    return () => target.anchor.setAttribute('aria-expanded', 'false');
  }, [target, place]);

  React.useEffect(() => {
    const onDoc = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node) && !target.anchor.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const onMove = (): void => { if (!place()) onClose(); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [target, onClose, place]);

  const copySummary = (): boolean =>
    copyRichSync(summaryHtml(summaryHeader(m, svcLabel), sanitizeBody(m.body), link));

  const act = (fn: () => void): ((e: React.MouseEvent) => void) => (e) => { e.stopPropagation(); fn(); onClose(); };
  const item = (icon: IconName, label: string, onClick: () => void): React.ReactNode => (
    <button type="button" className="share-item" role="menuitem" onClick={act(onClick)}>
      <Icon name={icon} /><span>{label}</span>
    </button>
  );

  return (
    <div ref={ref} className="share-menu open" role="menu" aria-label="Share this update"
      style={pos ? { position: 'fixed', top: pos.top, left: pos.left } : { position: 'fixed', top: 0, left: -9999, visibility: 'hidden' }}>
      {item('share-link', 'Copy link', () => {
        copyText(link).then((ok) => toast(ok ? `Link copied - ${m.id}` : 'Copy failed - browser blocked clipboard'), () => toast('Copy failed - browser blocked clipboard'));
      })}
      {item('share-copy', 'Copy summary', () => {
        toast(copySummary() ? `${m.id} copied - ready to paste` : 'Copy failed - select the message and press Ctrl+C');
      })}
      {m.url && item('share-admin', 'Copy link to Admin Center', () => {
        copyText(m.url).then((ok) => toast(ok ? `Admin Center link copied - ${m.id}` : 'Copy failed - browser blocked clipboard'), () => toast('Copy failed - browser blocked clipboard'));
      })}
      {teamsUrl && item('share-teams', 'Share to Teams', () => {
        // Copy synchronously, then open the channel on the same click so pop-up blockers allow it.
        const ok = copySummary();
        if (openLink) openLink(teamsUrl); else window.open(teamsUrl, '_blank', 'noopener');
        toast(ok ? 'Card copied - paste it into the channel' : 'Copy failed - select the message and press Ctrl+C');
      })}
      {item('share-mail', 'Share via email', () => {
        // Always a mailto: link; the page URL only ever lands in its (encoded) query.
        const href = 'mailto:?' + emailQuery(m, link);
        if (openLink) openLink(href); else window.location.href = href;
      })}
    </div>
  );
};

/** Bottom-centre notice, as on the dashboard. */
export const Toast: React.FC<{ text: string; show: boolean }> = ({ text, show }) => (
  <div className={`toast${show ? ' show' : ''}`} role="status" aria-live="polite">{text}</div>
);
