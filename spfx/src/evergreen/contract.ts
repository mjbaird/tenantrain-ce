// evergreen.json, schemaVersion 1 - see docs/data-contract.md. Fields the full TenantRain
// suite adds are allowed (and ignored), so a suite file loads too.

export type Severity = 'normal' | 'high' | 'critical';

/** A date-time in the JSON file. The file format uses JSON null for "no date". */
// eslint-disable-next-line @rushstack/no-new-null
export type JsonDate = string | null;

export interface IEvergreenMessage {
  id: string;
  title: string;
  service: string;
  services: string[];
  severity: Severity | string;
  isMajor: boolean;
  tags: string[];
  actionRequired: JsonDate;
  start: JsonDate;
  end: JsonDate;
  lastModified: string;
  body: string;
  url: string;
}

export interface ITabDef {
  key: string;
  label: string;
  count: number;
}

export interface IEvergreenMeta {
  generated: string;
  daysBack: number;
  totalMessages: number;
  majorCount: number;
  servicesCount: number;
  generator?: string;
  sample?: boolean;
}

export interface IEvergreenDocument {
  schemaVersion: number;
  meta: IEvergreenMeta;
  services: string[];
  tabDefs: ITabDef[];
  messages: IEvergreenMessage[];
}

export const SCHEMA_VERSION: number = 1;

/** Minimal structural check: enough to render safely, tolerant of suite supersets. */
export function isEvergreenDocument(value: unknown): value is IEvergreenDocument {
  const v = value as IEvergreenDocument;
  return !!v && typeof v === 'object' &&
    v.schemaVersion === SCHEMA_VERSION &&
    !!v.meta && typeof v.meta === 'object' &&
    Array.isArray(v.messages) && Array.isArray(v.services) && Array.isArray(v.tabDefs);
}
