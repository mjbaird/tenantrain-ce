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
  }

  protected async onTeardown(): Promise<void> {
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
