import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Version } from '@microsoft/sp-core-library';
import { type IPropertyPaneConfiguration, PropertyPaneTextField } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { SPHttpClient } from '@microsoft/sp-http';

import * as strings from 'EvergreenWebPartStrings';
import { EvergreenApp } from '../../evergreen/components/EvergreenApp';
import { type ILoadResult, loadEvergreen } from '../../evergreen/dataSource';
import type { IEvergreenDocument } from '../../evergreen/contract';
import sample from '../../evergreen/evergreen.sample.json';

export interface IEvergreenWebPartProps {
  dataUrl: string;
  teamsChannelUrl: string;
}

export default class EvergreenWebPart extends BaseClientSideWebPart<IEvergreenWebPartProps> {
  private _root: Root | undefined;
  private _load: ILoadResult | undefined;

  protected async onInit(): Promise<void> {
    await super.onInit();
    await this._loadData();
  }

  public render(): void {
    if (!this._root) this._root = createRoot(this.domElement);
    if (!this._load) return;
    this._root.render(React.createElement(EvergreenApp, {
      load: this._load,
      teamsChannelUrl: /^https:\/\//i.test(this.properties.teamsChannelUrl || '') ? this.properties.teamsChannelUrl : undefined,
      defaultTheme: 'light'
    }));
  }

  protected onDispose(): void {
    this._root?.unmount();
    this._root = undefined;
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected get disableReactivePropertyChanges(): boolean {
    return true;
  }

  protected async onAfterPropertyPaneChangesApplied(): Promise<void> {
    await this._loadData();
    this.render();
  }

  private async _loadData(): Promise<void> {
    const web = this.context.pageContext.web.absoluteUrl;
    const origin = new URL(web).origin;
    const fetchJson = async (url: string): Promise<unknown> => {
      const res = await this.context.spHttpClient.get(url, SPHttpClient.configurations.v1, {
        headers: { Accept: 'application/json' }, cache: 'no-store'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };
    this._load = await loadEvergreen(fetchJson, this.properties.dataUrl, origin, web, sample as unknown as IEvergreenDocument);
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return {
      pages: [{
        header: { description: strings.PropertyPaneDescription },
        groups: [{
          groupName: strings.DataGroupName,
          groupFields: [
            PropertyPaneTextField('dataUrl', {
              label: strings.DataUrlFieldLabel,
              description: strings.DataUrlFieldDescription,
              placeholder: '/sites/TenantRainCE/TenantRainData/evergreen.json'
            })
          ]
        }, {
          groupName: strings.SharingGroupName,
          groupFields: [
            PropertyPaneTextField('teamsChannelUrl', {
              label: strings.TeamsChannelFieldLabel,
              description: strings.TeamsChannelFieldDescription,
              placeholder: 'https://teams.microsoft.com/l/channel/...'
            })
          ]
        }]
      }]
    };
  }
}
