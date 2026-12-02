import * as React from 'react';
import { badgeClass } from './format';
import { svcLabel } from '../model';

export const Badges: React.FC<{ tags: string[]; isMajor: boolean }> = ({ tags, isMajor }) => (
  <span className="row-badges">
    {isMajor && <span className="badge b-major">MAJOR</span>}
    {(tags || []).map((t) => <span key={t} className={`badge ${badgeClass(t)}`}>{String(t).toUpperCase()}</span>)}
  </span>
);

export const ServiceTags: React.FC<{ services: string[] }> = ({ services }) => (
  <span className="svc-tags">
    {(services || []).map((s) => <span key={s} className="svc-tag" title={s}>{svcLabel(s)}</span>)}
  </span>
);
