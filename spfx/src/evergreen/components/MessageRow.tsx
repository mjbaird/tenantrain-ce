import * as React from 'react';
import type { IEvergreenMessage } from '../contract';
import { Badges, ServiceTags } from './Badges';
import { fmtDate } from './format';

export interface IMessageRowProps {
  message: IEvergreenMessage;
  isNew: boolean;
  onOpen: (id: string) => void;
}

export const MessageRow: React.FC<IMessageRowProps> = React.memo(({ message: m, isNew, onOpen }) => {
  const open = (): void => onOpen(m.id);
  const published = fmtDate(m.start);
  const updated = fmtDate(m.lastModified);
  return (
    <div className={`row${m.isMajor ? ' major' : ''}${isNew ? ' is-new' : ''}`} data-mc={m.id}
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
      </div>
    </div>
  );
});
MessageRow.displayName = 'MessageRow';
