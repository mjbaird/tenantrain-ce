// Local preview harness: renders the real EvergreenApp outside SharePoint, against the
// bundled sample (or ?data=<url> for another evergreen.json). `npm run harness`, then open
// temp/harness/index.html. Used for screenshots and visual checks; not shipped.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { EvergreenApp } from '../../src/evergreen/components/EvergreenApp';
import { loadEvergreen } from '../../src/evergreen/dataSource';
import type { IEvergreenDocument } from '../../src/evergreen/contract';
import sample from '../../src/evergreen/evergreen.sample.json';

const params = new URLSearchParams(location.search);
const fetchJson = async (url: string): Promise<unknown> => {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
const origin = params.get('origin') || location.origin;

loadEvergreen(fetchJson, params.get('data') || undefined, origin, origin, sample as unknown as IEvergreenDocument)
  .then((load) => {
    const filters = params.get('q') ? { query: params.get('q') as string } : undefined;
    createRoot(document.getElementById('app') as HTMLElement).render(
      <EvergreenApp load={load} initialFilters={filters} initialMessageId={params.get('open') || undefined}
        teamsChannelUrl={params.get('teams') || undefined} />);
  })
  .catch((e) => { document.body.textContent = String(e); });
