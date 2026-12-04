// Finds and loads evergreen.json. Lookup order (docs/roadmap.md, "Convention, not configuration"):
//   1. an explicit dataUrl (web part property / Copilot tool argument)
//   2. the convention path /sites/TenantRainCE/TenantRainData/evergreen.json on this tenant
//   3. the location before 0.2.5, /sites/TenantRainCE/SitePages/evergreen.json, until -Install has moved it
//   4. the bundled sample, with a "not configured" notice
// The tenant origin comes from the host at runtime, so the package holds no tenant URL.

import { type IEvergreenDocument, isEvergreenDocument } from './contract';

export const CONVENTION_PATH: string = '/sites/TenantRainCE/TenantRainData/evergreen.json';

/** Where the data file lived before 0.2.5; still read so sites keep working until -Install is re-run. */
export const LEGACY_PATH: string = '/sites/TenantRainCE/SitePages/evergreen.json';

/** The Evergreen page Publish-Evergreen.ps1 -Install creates; shared links from Copilot point here. */
export const DASHBOARD_PAGE_PATH: string = '/sites/TenantRainCE/SitePages/evergreen.aspx';

export type DataSource = 'configured' | 'convention' | 'sample';

export interface ILoadResult {
  doc: IEvergreenDocument;
  source: DataSource;
  /** URL the data came from (not set for the bundled sample). */
  url?: string;
  /** Why earlier candidates failed, for the notice banner. */
  problems: string[];
}

/** Fetches a URL and returns parsed JSON; throws with an HTTP status in the message on failure. */
export type JsonFetcher = (url: string) => Promise<unknown>;

/** Resolves an absolute, server-relative ("/sites/...") or web-relative ("Evergreen/x.json") URL. */
export function resolveUrl(url: string, origin: string, webUrl: string): string {
  const u = url.trim();
  if (/^https:\/\//i.test(u)) return u;
  if (u.charAt(0) === '/') return origin.replace(/\/$/, '') + u;
  return webUrl.replace(/\/$/, '') + '/' + u.replace(/^\.?\//, '');
}

export function candidateUrls(configured: string | undefined, origin: string, webUrl: string):
  { url: string; source: DataSource }[] {
  const out: { url: string; source: DataSource }[] = [];
  if (configured && configured.trim()) out.push({ url: resolveUrl(configured, origin, webUrl), source: 'configured' });
  for (const path of [CONVENTION_PATH, LEGACY_PATH]) {
    const conv = resolveUrl(path, origin, webUrl);
    if (!out.some((c) => c.url.toLowerCase() === conv.toLowerCase())) out.push({ url: conv, source: 'convention' });
  }
  return out;
}

export async function loadEvergreen(
  fetchJson: JsonFetcher, configured: string | undefined, origin: string, webUrl: string, sample: IEvergreenDocument
): Promise<ILoadResult> {
  const problems: string[] = [];
  for (const c of candidateUrls(configured, origin, webUrl)) {
    try {
      const data = await fetchJson(c.url);
      if (isEvergreenDocument(data)) return { doc: data, source: c.source, url: c.url, problems };
      problems.push(`${c.url}: not an Evergreen data file (schemaVersion 1)`);
    } catch (e) {
      problems.push(`${c.url}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { doc: sample, source: 'sample', problems };
}
