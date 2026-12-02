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
// ?chrome=1 imitates a SharePoint page: a fixed suite bar, then a scrolling region that starts
// with the site header - so overlay positioning can be checked without a tenant.
if (params.get('chrome')) {
  const app = document.getElementById('app') as HTMLElement;
  const shell = document.createElement('div');
  shell.style.cssText = 'height:100vh;display:flex;flex-direction:column';
  shell.innerHTML = '<div id="fakeSuite" style="height:48px;flex:none;background:#0f6cbd;color:#fff;font:14px sans-serif;padding:14px">SharePoint</div>'
    + '<div id="fakeScroll" style="flex:1;overflow:auto"><div id="fakeHeader" style="height:112px;background:#fff;border-bottom:1px solid #ddd;font:20px sans-serif;padding:40px">TenantRain CE</div></div>';
  app.parentElement!.insertBefore(shell, app);
  (shell.querySelector('#fakeScroll') as HTMLElement).appendChild(app);
}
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
