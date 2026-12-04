import { CONVENTION_PATH, LEGACY_PATH, candidateUrls, loadEvergreen, resolveUrl } from './dataSource';
import type { IEvergreenDocument } from './contract';
import sampleJson from './evergreen.sample.json';

const sample = sampleJson as unknown as IEvergreenDocument;

const ORIGIN = 'https://contoso.sharepoint.com';
const WEB = 'https://contoso.sharepoint.com/sites/news';

describe('resolveUrl', () => {
  it('handles absolute, server-relative and web-relative URLs', () => {
    expect(resolveUrl('https://fabrikam.sharepoint.com/x.json', ORIGIN, WEB)).toBe('https://fabrikam.sharepoint.com/x.json');
    expect(resolveUrl('/sites/a/b.json', ORIGIN, WEB)).toBe('https://contoso.sharepoint.com/sites/a/b.json');
    expect(resolveUrl('Shared Documents/e.json', ORIGIN, WEB)).toBe('https://contoso.sharepoint.com/sites/news/Shared Documents/e.json');
  });
});

describe('candidateUrls', () => {
  it('is the convention path on this tenant, then the pre-0.2.5 one, when nothing is configured', () => {
    expect(candidateUrls('', ORIGIN, WEB)).toEqual([
      { url: ORIGIN + '/sites/TenantRainCE/TenantRainData/evergreen.json', source: 'convention' },
      { url: ORIGIN + LEGACY_PATH, source: 'convention' }
    ]);
  });
  it('tries the configured URL first and does not repeat a convention path', () => {
    expect(candidateUrls('/sites/x/e.json', ORIGIN, WEB).map((c) => c.source)).toEqual(['configured', 'convention', 'convention']);
    expect(candidateUrls(CONVENTION_PATH, ORIGIN, WEB)).toHaveLength(2);
  });
});

describe('loadEvergreen', () => {
  it('uses the first candidate that returns a valid file', async () => {
    const seen: string[] = [];
    const r = await loadEvergreen(async (u) => { seen.push(u); if (u.indexOf('/x/') !== -1) throw new Error('HTTP 404'); return sample; },
      '/sites/x/e.json', ORIGIN, WEB, sample);
    expect(r.source).toBe('convention');
    expect(r.url).toBe(ORIGIN + CONVENTION_PATH);
    expect(r.problems).toEqual(['https://contoso.sharepoint.com/sites/x/e.json: HTTP 404']);
    expect(seen).toHaveLength(2);
  });
  it('still finds a file in Site Pages (before 0.2.5)', async () => {
    const r = await loadEvergreen(async (u) => { if (u.indexOf('/SitePages/') === -1) throw new Error('HTTP 404'); return sample; },
      undefined, ORIGIN, WEB, sample);
    expect(r.source).toBe('convention');
    expect(r.url).toBe(ORIGIN + LEGACY_PATH);
  });
  it('rejects files that are not schemaVersion 1 and falls back to the sample', async () => {
    const r = await loadEvergreen(async () => ({ schemaVersion: 2, messages: [] }), undefined, ORIGIN, WEB, sample);
    expect(r.source).toBe('sample');
    expect(r.url).toBeUndefined();
    expect(r.problems[0]).toMatch(/not an Evergreen data file/);
  });
});
