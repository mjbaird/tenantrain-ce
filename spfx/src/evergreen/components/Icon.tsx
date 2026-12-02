import * as React from 'react';
import { ICONS, type IconName } from '../icons';

/** Renders one of the static SVG icons (never data) inline. */
export const Icon: React.FC<{ name: IconName; className?: string }> = ({ name, className }) => (
  <span className={className} style={className ? undefined : { display: 'contents' }} aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
);
