import type { IEvergreenMessage } from './contract';
import { deepLink, emailHref, parseDeepLink, summaryHeader, summaryHtml, teamsLink } from './share';
import { svcLabel } from './model';

const m: IEvergreenMessage = {
  id: 'MC9900102', title: 'Retire <legacy> rules & more', service: 'Exchange Online', services: ['Exchange Online', 'Microsoft Outlook'],
  severity: 'high', isMajor: true, tags: [], actionRequired: '2027-01-14T15:00:00Z', start: '2026-10-21T13:00:00Z', end: null,
  lastModified: '2026-11-28T14:00:00Z', body: '<p>Rules stop &amp; <b>migrate</b>.</p>',
  url: 'https://admin.microsoft.com/Adminportal/Home#/MessageCenter/:/messages/MC9900102'
};

describe('deep links', () => {
  const PAGE = 'https://contoso.sharepoint.com/sites/TenantRainCE/SitePages/evergreen.aspx';
  it('builds <page>?env=WebView#mc=<id>', () => {
    expect(deepLink('MC1', PAGE)).toBe(PAGE + '?env=WebView#mc=MC1');
  });
  it('keeps other query parameters, replaces any env value and any existing hash', () => {
    expect(deepLink('MC1', PAGE + '?debug=1#mc=MC2')).toBe(PAGE + '?debug=1&env=WebView#mc=MC1');
    expect(deepLink('MC1', PAGE + '?env=Embedded&a=b')).toBe(PAGE + '?env=WebView&a=b#mc=MC1');
    expect(deepLink('MC1', PAGE + '?env=WebView')).toBe(PAGE + '?env=WebView#mc=MC1');
  });
  it('round-trips through parseDeepLink', () => {
    expect(parseDeepLink(deepLink('MC1234567', PAGE + '?debug=1'))).toBe('MC1234567');
  });
  it('parses #mc= and ?mc= links, case-insensitively', () => {
    expect(parseDeepLink('https://x/p.aspx#mc=MC123456')).toBe('MC123456');
    expect(parseDeepLink('https://x/p.aspx?a=1&mc=mc42')).toBe('MC42');
    expect(parseDeepLink('https://x/p.aspx#other')).toBeUndefined();
    expect(parseDeepLink('https://x/p.aspx#mc=<script>')).toBeUndefined();
  });
});

describe('summary', () => {
  it('header is "id | title | (services)" with display labels', () => {
    expect(summaryHeader(m, svcLabel)).toBe('MC9900102 | Retire <legacy> rules & more | (Exchange Online) (Outlook)');
  });
  it('escapes the header and link but keeps the (already sanitized) body', () => {
    const html = summaryHtml('A <b> & "q"', '<p>body</p>', 'https://x/p.aspx#mc=MC1');
    expect(html).toBe('<p><b>A &lt;b&gt; &amp; &quot;q&quot;</b></p><p>body</p><p><a href="https://x/p.aspx#mc=MC1">View on dashboard</a></p>');
  });
});

describe('emailHref', () => {
  it('has the dashboard layout: subject, facts, plain body, both links', () => {
    const href = emailHref(m, 'https://x/p.aspx#mc=MC9900102');
    expect(href.indexOf('mailto:?subject=')).toBe(0);
    const subject = decodeURIComponent(/subject=([^&]*)/.exec(href)![1]);
    const body = decodeURIComponent(/body=(.*)$/.exec(href)![1]);
    expect(subject).toBe('[MC9900102] Retire <legacy> rules & more');
    expect(body).toContain('Service: Exchange Online, Microsoft Outlook');
    expect(body).toContain('Severity: high');
    expect(body).toContain('Rules stop & migrate.');
    expect(body).toContain('View on dashboard: https://x/p.aspx#mc=MC9900102'); // emailHref uses the link it's given
    expect(body).toContain('Open in Admin Center: ' + m.url);
    expect(body).not.toContain('<b>');
  });
  it('truncates long bodies at 600 characters', () => {
    const long = emailHref({ ...m, body: '<p>' + 'word '.repeat(400) + '</p>' }, 'https://x');
    const body = decodeURIComponent(/body=(.*)$/.exec(long)![1]);
    expect(body).toMatch(/word\.\.\.\n/);
  });
});

describe('teamsLink', () => {
  it('keeps Teams channel links and refuses anything else', () => {
    const ch = 'https://teams.microsoft.com/l/channel/19%3Aabc%40thread.tacv2/General?groupId=g&tenantId=t';
    expect(teamsLink(ch)).toBe(ch);
    expect(teamsLink('https://TEAMS.microsoft.com/l/channel/x')).toBe('https://teams.microsoft.com/l/channel/x');
    expect(teamsLink('https://teams.cloud.microsoft/l/channel/x')).toBe('https://teams.cloud.microsoft/l/channel/x');
    expect(teamsLink('https://evil.example/l/channel/x')).toBeUndefined();
    expect(teamsLink('https://teams.microsoft.com.evil.example/x')).toBeUndefined();
    expect(teamsLink('http://teams.microsoft.com/l/channel/x')).toBeUndefined();
    expect(teamsLink('mailto:someone@example.com')).toBeUndefined();
    expect(teamsLink('')).toBeUndefined();
    expect(teamsLink(undefined)).toBeUndefined();
  });
});
