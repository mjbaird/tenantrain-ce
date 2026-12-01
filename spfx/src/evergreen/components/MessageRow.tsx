import * as React from 'react';
import type { IEvergreenMessage } from '../contract';
import { Badges, ServiceTags } from './Badges';
import { fmtDate } from './format';
import { Icon } from './Icon';

export interface IMessageRowProps {
  message: IEvergreenMessage;
  isNew: boolean;
  onOpen: (id: string) => void;
  onShare: (m: IEvergreenMessage, anchor: HTMLElement) => void;
  highlight?: boolean;
}

export const MessageRow: React.FC<IMessageRowProps> = React.memo(({ message: m, isNew, onOpen, onShare, highlight }) => {
  const open = (): void => onOpen(m.id);
  const published = fmtDate(m.start);
  const updated = fmtDate(m.lastModified);
  return (
    <div className={`row${m.isMajor ? ' major' : ''}${isNew ? ' is-new' : ''}${highlight ? ' deep-link-hit' : ''}`} data-mc={m.id}
      data-severity={m.severity} role="button" tabIndex={0} onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}>
      <span className="row-stripe" />
      <div className="row-main">
        <div className="row-headline">
          <span className="mc-id">{m.id}</span>
          <span className="new-dot" title="New since your last visit" />
          <span className="row-title">{m.title}</span>
        </div>
        <div className="row-sub">
          <span className="row-date" title={`Published ${published} / Last updated ${updated}`}>
            Published {published}<span className="rd-sep">·</span>Updated {updated}
          </span>
          <ServiceTags services={m.services && m.services.length ? m.services : [m.service]} />
          <Badges tags={m.tags} isMajor={m.isMajor} />
        </div>
      </div>
      <div className="row-side">
        {m.actionRequired && <span className="mc-act" title="Action required by">Act by {fmtDate(m.actionRequired)}</span>}
        <button type="button" className="kebab-btn" title="Share this update" aria-label="Share this update"
          aria-haspopup="true" aria-expanded="false"
          onClick={(e) => { e.stopPropagation(); onShare(m, e.currentTarget); }}
          onKeyDown={(e) => e.stopPropagation()}>
          <Icon name="kebab" />
        </button>
      </div>
    </div>
  );
});
MessageRow.displayName = 'MessageRow';
