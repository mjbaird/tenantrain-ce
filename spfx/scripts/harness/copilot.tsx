// Copilot preview harness: hosts the real EvergreenCopilotView with a stand-in bridge that
// records calls in window.__bridgeCalls. Query: ?args=<json tool arguments>&theme=dark&mode=fullscreen
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import type { ICopilotComponentHostContext, ISPCopilotBridge, SPCopilotDisplayMode } from '@microsoft/sp-copilot-component';
import { EvergreenCopilotView } from '../../src/copilotComponents/evergreen/components/EvergreenCopilotView';
import { loadEvergreen } from '../../src/evergreen/dataSource';
import type { IEvergreenDocument } from '../../src/evergreen/contract';
import sample from '../../src/evergreen/evergreen.sample.json';

declare global { interface Window { __bridgeCalls: { method: string; arg: unknown }[] } }
window.__bridgeCalls = [];
const record = (method: string) => async (arg: unknown): Promise<{ isError: boolean }> => {
  window.__bridgeCalls.push({ method, arg: JSON.parse(JSON.stringify(arg)) });
  return { isError: false };
};
const bridge = {
  openLinkAsync: record('openLink'),
  sendFollowUpMessageAsync: record('sendFollowUp'),
  updateModelContextAsync: async (c: unknown) => { await record('updateModelContext')(c); },
  callServerToolAsync: async () => ({ content: [] }),
  readServerResourceAsync: async () => ({ contents: [] }),
  listServerResourcesAsync: async () => ({ resources: [] })
} as unknown as ISPCopilotBridge;

const q = new URLSearchParams(location.search);
const args = q.get('args') ? JSON.parse(q.get('args') as string) : {};

const Host: React.FC<{ load: Parameters<typeof EvergreenCopilotView>[0]['load'] }> = ({ load }) => {
  const [mode, setMode] = React.useState<SPCopilotDisplayMode>((q.get('mode') as SPCopilotDisplayMode) || 'inline');
  const [openId, setOpenId] = React.useState<string | undefined>();
  const host: ICopilotComponentHostContext = {
    theme: q.get('theme') === 'dark' ? 'dark' : 'light', displayMode: mode, availableDisplayModes: ['inline', 'fullscreen']
  };
  const view = <EvergreenCopilotView load={load} args={args} hostContext={host} bridge={bridge}
    shareBaseUrl="https://contoso.sharepoint.com/sites/TR-Evergreen-CE/SitePages/Evergreen.aspx"
    openMessageId={openId} onExpand={(id) => { setOpenId(id); setMode('fullscreen'); }} />;
  return mode === 'fullscreen'
    ? <div id="frame" className="full">{view}</div>
    : <div className="chat"><div className="bubble">Here's what I found in your Message Center:</div><div id="frame" className="inline">{view}</div></div>;
};

const root = createRoot(document.getElementById('app') as HTMLElement);
root.render(<Host load={undefined} />);
const fetchJson = async (u: string): Promise<unknown> => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
loadEvergreen(fetchJson, q.get('data') || undefined, location.origin, location.origin, sample as unknown as IEvergreenDocument)
  .then((load) => setTimeout(() => root.render(<Host load={load} />), Number(q.get('delay') || 0)));
