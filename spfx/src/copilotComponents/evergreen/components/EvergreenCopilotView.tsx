import * as React from 'react';
import type { ICopilotComponentHostContext, ISPCopilotBridge } from '@microsoft/sp-copilot-component';
import { createCopilotTextContent } from '@microsoft/sp-copilot-component';

import type { IEvergreenMessage, ITabDef } from '../../../evergreen/contract';
import type { ILoadResult } from '../../../evergreen/dataSource';
import { type IToolArgs, filtersFromArgs } from '../../../evergreen/copilotArgs';
import { type IFilters, htmlToText, localDate, matchesFilters, svcLabel } from '../../../evergreen/model';
import { EvergreenApp } from '../../../evergreen/components/EvergreenApp';
import { CopilotSummary } from '../../../evergreen/components/CopilotSummary';

export interface IEvergreenCopilotViewProps {
  load: ILoadResult | undefined;
  args: IToolArgs;
  hostContext: ICopilotComponentHostContext;
  bridge: ISPCopilotBridge;
  /** Page that shared links point to (there is no page URL inside Copilot). */
  shareBaseUrl: string;
  /** Message to open when the full dashboard mounts. */
  openMessageId?: string;
  onExpand: (messageId?: string) => void;
}

const MAX_CONTEXT_ITEMS = 40;

function describeFilters(f: IFilters, tabDefs: ITabDef[]): string[] {
  const chips: string[] = [];
  f.tabs.forEach((k) => { const t = tabDefs.filter((d) => d.key === k)[0]; chips.push(t ? t.label : k); });
  f.services.forEach((s) => chips.push(svcLabel(s)));
  if (f.dateFrom) chips.push(`Updated since ${f.dateFrom}`);
  if (f.query) chips.push(`“${f.query}”`);
  return chips;
}

const line = (m: IEvergreenMessage): string =>
  `- ${m.id} | ${m.title} | ${(m.services && m.services.length ? m.services : [m.service]).join(', ')} | updated ${localDate(m.lastModified)}` +
  (m.actionRequired ? ` | act by ${localDate(m.actionRequired)}` : '') + (m.isMajor ? ' | major' : '');

/**
 * Inline: a summary card for the prompt's filters. Fullscreen: the full Evergreen dashboard,
 * starting from the same filters. Either way, what's on screen is shared with Copilot as model
 * context, so follow-up questions ("which of these need action?") are grounded in it.
 */
export const EvergreenCopilotView: React.FC<IEvergreenCopilotViewProps> = (p) => {
  const { load, args, hostContext, bridge } = p;
  const services = load ? load.doc.services : [];
  const mapped = React.useMemo(() => filtersFromArgs(args, services), [args, services]);
  // Asked for one message: the card shows just that one.
  const inlineFilters = React.useMemo<IFilters>(
    () => (mapped.messageId ? { ...mapped.filters, query: mapped.messageId } : mapped.filters), [mapped]);
  const fullscreen = hostContext.displayMode === 'fullscreen';
  const canExpand = !hostContext.availableDisplayModes || hostContext.availableDisplayModes.indexOf('fullscreen') !== -1;
  const defaultTheme = hostContext.theme === 'dark' ? 'dark' : 'light';
  const generated = load ? localDate(load.doc.meta.generated) : '';

  const shareVisible = React.useCallback((visible: IEvergreenMessage[]): void => {
    if (!load) return;
    const total = load.doc.messages.length;
    const text = [
      `The user is looking at the Evergreen dashboard (Microsoft 365 Message Center${load.source === 'sample' ? ', SAMPLE DATA - not this tenant' : ''}, data as of ${generated}).`,
      `Showing ${visible.length} of ${total} messages.` + (visible.length > MAX_CONTEXT_ITEMS ? ` First ${MAX_CONTEXT_ITEMS}:` : ''),
      ...visible.slice(0, MAX_CONTEXT_ITEMS).map(line)
    ].join('\n');
    bridge.updateModelContextAsync({
      content: [createCopilotTextContent(text)],
      structuredContent: {
        source: 'evergreen', sample: load.source === 'sample', dataAsOf: load.doc.meta.generated, shown: visible.length, total,
        messages: visible.slice(0, MAX_CONTEXT_ITEMS).map((m) => ({
          id: m.id, title: m.title, services: m.services, severity: m.severity, isMajor: m.isMajor,
          lastModified: m.lastModified, actionRequired: m.actionRequired, url: m.url
        }))
      }
    }).catch(() => undefined);
  }, [bridge, load, generated]);

  // Inline: share the card's matches once per load/arguments.
  React.useEffect(() => {
    if (!load || fullscreen) return;
    shareVisible(load.doc.messages.filter((m) => matchesFilters(m, inlineFilters)));
  }, [load, fullscreen, inlineFilters, shareVisible]);

  const openLink = React.useCallback((url: string): void => {
    bridge.openLinkAsync(url).then((r) => { if (r && r.isError) window.open(url, '_blank', 'noopener'); },
      () => window.open(url, '_blank', 'noopener'));
  }, [bridge]);

  const ask = React.useCallback((m: IEvergreenMessage): void => {
    const body = htmlToText(m.body).slice(0, 6000);
    const facts = [
      `${m.id}: ${m.title}`,
      `Services: ${(m.services || []).join(', ')}`,
      `Severity: ${m.severity}${m.isMajor ? ' (major change)' : ''}`,
      `Published: ${localDate(m.start)} | Updated: ${localDate(m.lastModified)}${m.actionRequired ? ` | Act by: ${localDate(m.actionRequired)}` : ''}`,
      `Admin center: ${m.url}`,
      '', body
    ].join('\n');
    bridge.updateModelContextAsync({
      content: [createCopilotTextContent(`Full text of the Message Center message the user is asking about:\n${facts}`)],
      structuredContent: { source: 'evergreen', message: { ...m, body } }
    }).catch(() => undefined).then(() => bridge.sendFollowUpMessageAsync([createCopilotTextContent(
      `Summarize ${m.id} ("${m.title}"): what is changing, who is affected, and what we need to do` +
      (m.actionRequired ? ` before ${localDate(m.actionRequired)}` : '') + '.')]))
      .catch(() => undefined);
  }, [bridge]);

  if (!fullscreen || !load) {
    return (
      <CopilotSummary load={load} filters={inlineFilters} chips={load ? describeFilters(inlineFilters, load.doc.tabDefs) : []}
        defaultTheme={defaultTheme} canExpand={canExpand} onExpand={p.onExpand} />
    );
  }

  return (
    <EvergreenApp key={p.openMessageId || mapped.messageId || 'all'} load={load} defaultTheme={defaultTheme}
      initialFilters={mapped.filters} initialMessageId={p.openMessageId || mapped.messageId}
      shareBaseUrl={p.shareBaseUrl} readDeepLink={false}
      openLink={openLink} onVisibleChange={shareVisible} onAsk={ask} />
  );
};
