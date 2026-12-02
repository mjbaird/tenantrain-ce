import * as React from 'react';
import type { IGroup } from '../model';
import type { IEvergreenMessage } from '../contract';
import { MessageRow } from './MessageRow';

export interface IMessageGroupProps {
  group: IGroup;
  headerless: boolean;
  open: boolean;
  onToggle: (key: string) => void;
  newIds: Set<string>;
  onOpen: (id: string) => void;
  onShare: (m: IEvergreenMessage, anchor: HTMLElement) => void;
  highlightId?: string;
}

export const MessageGroup: React.FC<IMessageGroupProps> = ({ group, headerless, open, onToggle, newIds, onOpen, onShare, highlightId }) => (
  <section className={`service${open || headerless ? ' open' : ''}${headerless ? ' all-updates' : ''}`}>
    {!headerless && (
      <h2 role="button" tabIndex={0} aria-expanded={open} onClick={() => onToggle(group.key)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(group.key); } }}>
        <span className="svc-caret">▸</span> <span className="svc-name">{group.label}</span>{' '}
        <span className="svc-count" title="Total shown">{group.messages.length}</span>
        <span className="svc-stat svc-major-count" data-count={group.majorCount}>{group.majorCount} major</span>
      </h2>
    )}
    {(open || headerless) && (
      <div className="list">
        {group.messages.map((m) => <MessageRow key={m.id} message={m} isNew={newIds.has(m.id)} onOpen={onOpen} onShare={onShare}
          highlight={m.id === highlightId} />)}
      </div>
    )}
  </section>
);
