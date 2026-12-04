import * as React from 'react';
import type { ICopilotComponentHostContext, ISPCopilotBridge } from '@microsoft/sp-copilot-component';
import { createCopilotTextContent } from '@microsoft/sp-copilot-component';

import type { IEvergreenMessage, ITabDef } from '../../../evergreen/contract';
import type { ILoadResult } from '../../../evergreen/dataSource';
import { type IToolArgs, filtersFromArgs } from '../../../evergreen/copilotArgs';
import { type IFilters, matchesFilters, svcLabel } from '../../../evergreen/model';
import {
  MAX_CONTEXT_ITEMS, askFactsText, askPrompt, contextText, forgetAsk, messageFacts, pendingAsk, rememberAsk
} from '../../../evergreen/copilotContext';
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

function describeFilters(f: IFilters, tabDefs: ITabDef[]): string[] {
  const chips: string[] = [];
  f.tabs.forEach((k) => { const t = tabDefs.filter((d) => d.key === k)[0]; chips.push(t ? t.label : k); });
  f.services.forEach((s) => chips.push(svcLabel(s)));
  if (f.dateFrom) chips.push(`Updated since ${f.dateFrom}`);
  if (f.query) chips.push(`“${f.query}”`);
  return chips;
}

/**
 * Inline: a summary card for the prompt's filters. Fullscreen: the full Evergreen dashboard,
 * starting from the same filters. Either way, what's on screen is shared with Copilot as model
 * context, so follow-up questions ("which of these need action?") are grounded in it. The message
 * open in the detail panel is always part of that context, and an "Ask Copilot" survives Copilot
 * reloading the frame (see copilotContext.ts).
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

  // An "Ask Copilot" from just before a reload: reopen that message and keep it in context.
  const [askedId] = React.useState<string | undefined>(() => pendingAsk());
  const asked = load && askedId ? load.doc.messages.filter((m) => m.id === askedId)[0] : undefined;

  const askedLive = React.useRef(true);
  const visibleRef = React.useRef<IEvergreenMessage[] | undefined>(undefined);
  const openRef = React.useRef<IEvergreenMessage | undefined>(undefined);

  const pushContext = React.useCallback((): Promise<void> => {
    if (!load || !visibleRef.current) return Promise.resolve();
    const visible = visibleRef.current;
    const open = openRef.current || (askedLive.current ? asked : undefined);
    const text = contextText({ sample: load.source === 'sample', dataAsOf: load.doc.meta.generated, total: load.doc.messages.length }, visible, open);
    return bridge.updateModelContextAsync({
      content: [createCopilotTextContent(text)],
      structuredContent: {
        source: 'evergreen', sample: load.source === 'sample', dataAsOf: load.doc.meta.generated,
        shown: visible.length, total: load.doc.messages.length,
        openMessage: open ? { id: open.id, title: open.title, text: messageFacts(open) } : null,
        messages: visible.slice(0, MAX_CONTEXT_ITEMS).map((m) => ({
          id: m.id, title: m.title, services: m.services, severity: m.severity, isMajor: m.isMajor,
          lastModified: m.lastModified, actionRequired: m.actionRequired, url: m.url
        }))
      }
    }).then(() => undefined, () => undefined);
  }, [bridge, load, asked]);

  const shareVisible = React.useCallback((visible: IEvergreenMessage[]): void => {
    visibleRef.current = visible;
    pushContext().catch(() => undefined);
  }, [pushContext]);

  const openChanged = React.useCallback((m: IEvergreenMessage | undefined): void => {
    const before = openRef.current;
    openRef.current = m;
    // Closing the panel ends a pending ask: it isn't reopened or kept in context after that.
    if (before && !m) { askedLive.current = false; forgetAsk(); }
    if ((before && before.id) !== (m && m.id)) pushContext().catch(() => undefined);
  }, [pushContext]);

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
    rememberAsk(m.id);
    openRef.current = m;
    // Copilot doesn't reliably pass screen context with a follow-up, so the message's text goes
    // with the prompt: as a second block meant for the assistant (hosts that honour the audience
    // keep it out of the chat), or, if the host refuses that, inline with the prompt.
    const prompt = askPrompt(m);
    const facts = askFactsText(m);
    const inline = (): Promise<unknown> =>
      bridge.sendFollowUpMessageAsync([createCopilotTextContent(`${prompt}\n\n${facts}`)]);
    pushContext()
      .then(() => bridge.sendFollowUpMessageAsync([
        createCopilotTextContent(prompt),
        createCopilotTextContent(facts, { audience: ['assistant'], priority: 1 })
      ]))
      .then((r) => (r && r.isError ? inline() : undefined), () => inline())
      .catch(() => undefined);
  }, [bridge, pushContext]);

  if (!fullscreen || !load) {
    return (
      <CopilotSummary load={load} filters={inlineFilters} chips={load ? describeFilters(inlineFilters, load.doc.tabDefs) : []}
        defaultTheme={defaultTheme} canExpand={canExpand} onExpand={p.onExpand} />
    );
  }

  return (
    <EvergreenApp key={p.openMessageId || mapped.messageId || (asked && asked.id) || 'all'} load={load} defaultTheme={defaultTheme}
      initialFilters={mapped.filters} initialMessageId={p.openMessageId || mapped.messageId || (asked && asked.id)}
      shareBaseUrl={p.shareBaseUrl} readDeepLink={false}
      openLink={openLink} onVisibleChange={shareVisible} onAsk={ask} onOpenChange={openChanged} />
  );
};
