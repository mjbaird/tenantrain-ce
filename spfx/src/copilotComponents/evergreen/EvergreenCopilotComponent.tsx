import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BaseCopilotComponent } from '@microsoft/sp-copilot-component';
import { SPHttpClient } from '@microsoft/sp-http';

import { EvergreenCopilotView } from './components/EvergreenCopilotView';
import type { IEvergreenCopilotComponentProperties } from './EvergreenCopilotComponentProperties';
import { DASHBOARD_PAGE_PATH, type ILoadResult, loadEvergreen } from '../../evergreen/dataSource';
import type { IEvergreenDocument } from '../../evergreen/contract';
import sample from '../../evergreen/evergreen.sample.json';

const LOAD_TIMEOUT_MS = 15000;

/**
 * Evergreen in Microsoft 365 Copilot. Inline it shows a summary card for the prompt's filters;
 * expanded to fullscreen it is the full Evergreen dashboard. Data: the same evergreen.json the
 * web part reads (/sites/TenantRainCE/TenantRainData/evergreen.json on this tenant), with the
 * signed-in user's permissions.
 *
 * Init doesn't wait for the data: the card renders "Loading…" at once, so a slow or blocked
 * request can never leave the host waiting on the component.
 */
export default class EvergreenCopilotComponent extends BaseCopilotComponent<IEvergreenCopilotComponentProperties> {
  private _root: Root | undefined;
  private _load: ILoadResult | undefined;
  private _openMessageId: string | undefined;
  private _resize: ResizeObserver | undefined;
  private _sentSize = '';

  protected onInit(): Promise<void> {
    this._loadData().catch(() => undefined);
    return Promise.resolve();
  }

  protected render(): void {
    if (!this._root) this._root = createRoot(this.context.domElement);
    const origin = this._origin();
    this._root.render(React.createElement(EvergreenCopilotView, {
      load: this._load,
      args: this.properties || {},
      hostContext: this.hostContext,
      bridge: this.context.copilotBridge,
      shareBaseUrl: origin + DASHBOARD_PAGE_PATH,
      openMessageId: this._openMessageId,
      onExpand: (messageId?: string) => {
        this._openMessageId = messageId;
        this.requestDisplayModeAsync('fullscreen').then(() => this.render(), () => this.render());
      }
    }));
    this._fitFrame();
  }

  /**
   * Fullscreen sizing. This SDK version defers its own auto-resize, so the host can keep the
   * frame at the inline card's last height: the full dashboard then shows only its top part.
   * In fullscreen the component sizes the frame itself:
   *  - The host gave the container's height: fill exactly that, and scroll inside it (the
   *    masthead and filter rail stay put, the detail drawer fits the pane).
   *  - It didn't: report the dashboard's full content height as it changes, so the host grows
   *    the frame and the pane scrolls.
   * Inline, the card is left to the host.
   */
  private _fitFrame(): void {
    const el = this.context.domElement;
    const html = el.ownerDocument.documentElement;
    const body = el.ownerDocument.body;
    const host = this.hostContext || {};
    const dims = host.containerDimensions || {};
    const fixedHeight = dims.height || dims.maxHeight;
    const fullscreen = host.displayMode === 'fullscreen' && !!this._load;

    if (!fullscreen || fixedHeight) { this._resize?.disconnect(); this._resize = undefined; }
    if (!fullscreen) {
      el.style.height = ''; el.style.overflowY = ''; html.style.overflow = ''; body.style.margin = '';
      this._sentSize = '';
      return;
    }
    body.style.margin = '0';
    const send = (height: number): void => {
      const width = Math.round(dims.width || el.clientWidth || window.innerWidth);
      const key = `${width}x${height}`;
      if (!height || key === this._sentSize) return;
      this._sentSize = key;
      this.requestSizeChangeAsync(width, height).catch(() => undefined);
    };
    if (fixedHeight) {
      el.style.height = `${Math.round(fixedHeight)}px`;
      el.style.overflowY = 'auto';
      html.style.overflow = 'hidden';
      send(Math.round(fixedHeight));
      return;
    }
    el.style.height = ''; el.style.overflowY = ''; html.style.overflow = '';
    const measure = (): void => send(Math.ceil(Math.max(el.scrollHeight, el.getBoundingClientRect().height)));
    if (!this._resize && typeof ResizeObserver !== 'undefined') {
      let frame = 0;
      this._resize = new ResizeObserver(() => {
        if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; measure(); });
      });
      this._resize.observe(el);
    }
    window.requestAnimationFrame(measure);
  }

  protected async onTeardown(): Promise<void> {
    this._resize?.disconnect();
    this._resize = undefined;
    this._root?.unmount();
    this._root = undefined;
  }

  private _origin(): string {
    return new URL(this.context.pageContext.web.absoluteUrl).origin;
  }

  private async _loadData(): Promise<void> {
    const web = this.context.pageContext.web.absoluteUrl;
    const fetchJson = async (url: string): Promise<unknown> => {
      const res = await this.context.spHttpClient.get(url, SPHttpClient.configurations.v1, {
        headers: { Accept: 'application/json' }, cache: 'no-store'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };
    const fallback = sample as unknown as IEvergreenDocument;
    const timeout = new Promise<ILoadResult>((resolve) => setTimeout(() => resolve(
      { doc: fallback, source: 'sample', problems: [`No response within ${LOAD_TIMEOUT_MS / 1000}s`] }), LOAD_TIMEOUT_MS));
    this._load = await Promise.race([loadEvergreen(fetchJson, undefined, this._origin(), web, fallback), timeout]);
    this.render();
  }
}
