import type { IEvergreenDocument, IEvergreenMessage } from './contract';
import {
  EMPTY_FILTERS, categoryOf, facetCounts, groupMessages, htmlToText, matchesFilters, matchesTab, sortMessages, svcLabel
} from './model';
import sampleJson from './evergreen.sample.json';

const sample = sampleJson as unknown as IEvergreenDocument;

const msg = (o: Partial<IEvergreenMessage>): IEvergreenMessage => ({
  id: 'MC1', title: 't', service: 'Microsoft Teams', services: ['Microsoft Teams'], severity: 'normal', isMajor: false,
  tags: [], actionRequired: null, start: null, end: null, lastModified: '2026-11-01T00:00:00Z', body: '', url: 'https://x', ...o
});

describe('matchesTab', () => {
  it('treats high/critical severity or an act-by date as urgent', () => {
    expect(matchesTab(msg({ severity: 'high' }), 'critical-high')).toBe(true);
    expect(matchesTab(msg({ severity: 'critical' }), 'critical-high')).toBe(true);
    expect(matchesTab(msg({ actionRequired: '2027-01-01T00:00:00Z' }), 'critical-high')).toBe(true);
    expect(matchesTab(msg({}), 'critical-high')).toBe(false);
  });
  it('matches tags case-insensitively', () => {
    expect(matchesTab(msg({ tags: ['Admin impact'] }), 'admin impact')).toBe(true);
  });
  it('agrees with the tab counts the sync wrote into the sample', () => {
    for (const t of sample.tabDefs) {
      expect(sample.messages.filter((m) => matchesTab(m, t.key)).length).toBe(t.count);
    }
  });
});

describe('matchesFilters', () => {
  const m = msg({ id: 'MC42', title: 'Retirement of legacy rules', services: ['Exchange Online', 'Microsoft Outlook'],
    service: 'Exchange Online', tags: ['Retirement'], body: '<p>Migrate to <b>Conditional Access</b>.</p>',
    lastModified: '2026-11-15T12:00:00Z' });
  it('categories are OR-ed', () => {
    expect(matchesFilters(m, { ...EMPTY_FILTERS, tabs: ['major', 'retirement'] })).toBe(true);
    expect(matchesFilters(m, { ...EMPTY_FILTERS, tabs: ['major'] })).toBe(false);
  });
  it('a message matches a service filter through ANY of its services', () => {
    expect(matchesFilters(m, { ...EMPTY_FILTERS, services: ['Microsoft Outlook'] })).toBe(true);
    expect(matchesFilters(m, { ...EMPTY_FILTERS, services: ['Planner'] })).toBe(false);
  });
  it('search needs every word, and covers id, title, services, tags and body text', () => {
    expect(matchesFilters(m, { ...EMPTY_FILTERS, query: 'mc42 conditional' })).toBe(true);
    expect(matchesFilters(m, { ...EMPTY_FILTERS, query: 'outlook retirement' })).toBe(true);
    expect(matchesFilters(m, { ...EMPTY_FILTERS, query: 'conditional teams' })).toBe(false);
    expect(matchesFilters(m, { ...EMPTY_FILTERS, query: '<b>' })).toBe(false); // markup isn't searchable
  });
  it('dates filter on the updated date, inclusive', () => {
    expect(matchesFilters(m, { ...EMPTY_FILTERS, dateFrom: '2026-11-15', dateTo: '2026-11-15' })).toBe(true);
    expect(matchesFilters(m, { ...EMPTY_FILTERS, dateFrom: '2026-11-16' })).toBe(false);
  });
});

describe('sortMessages', () => {
  const a = msg({ id: 'MC100', lastModified: '2026-11-01T00:00:00Z', start: '2026-10-01T00:00:00Z', actionRequired: null });
  const b = msg({ id: 'MC200', lastModified: '2026-11-03T00:00:00Z', start: '2026-09-01T00:00:00Z', actionRequired: '2027-02-01T00:00:00Z' });
  const c = msg({ id: 'MC300', lastModified: '2026-11-02T00:00:00Z', start: null, actionRequired: '2027-01-01T00:00:00Z' });
  const ids = (list: IEvergreenMessage[]): string[] => list.map((x) => x.id);
  it('orders by each mode', () => {
    expect(ids(sortMessages([a, b, c], 'newest'))).toEqual(['MC200', 'MC300', 'MC100']);
    expect(ids(sortMessages([a, b, c], 'oldest'))).toEqual(['MC100', 'MC300', 'MC200']);
    expect(ids(sortMessages([a, b, c], 'published'))).toEqual(['MC100', 'MC200', 'MC300']); // missing date last
    expect(ids(sortMessages([a, b, c], 'action'))).toEqual(['MC300', 'MC200', 'MC100']);   // soonest first, none last
    expect(ids(sortMessages([a, b, c], 'mc'))).toEqual(['MC300', 'MC200', 'MC100']);
  });
  it('does not mutate its input', () => {
    const list = [a, b, c];
    sortMessages(list, 'oldest');
    expect(ids(list)).toEqual(['MC100', 'MC200', 'MC300']);
  });
});

describe('groupMessages', () => {
  it('service mode follows services[] order and labels drop "Microsoft "', () => {
    const groups = groupMessages(sample.messages, 'service', sample.services, sample.tabDefs);
    const order = groups.map((g) => g.key);
    expect(order).toEqual(sample.services.filter((s) => order.indexOf(s) !== -1));
    expect(groups.map((g) => g.label)).toContain('Teams');
    expect(groups.reduce((n, g) => n + g.messages.length, 0)).toBe(sample.messages.length);
  });
  it('category mode puts each message in exactly one group by precedence', () => {
    expect(categoryOf(msg({ severity: 'high', isMajor: true }))).toBe('Urgent');
    expect(categoryOf(msg({ isMajor: true, tags: ['User impact'] }))).toBe('Major update');
    expect(categoryOf(msg({ tags: ['Admin impact', 'User impact'] }))).toBe('User impact');
    expect(categoryOf(msg({ tags: ['Admin impact'] }))).toBe('Admin impact');
    expect(categoryOf(msg({}))).toBe('Uncategorized');
    const groups = groupMessages(sample.messages, 'category', sample.services, sample.tabDefs);
    expect(groups.slice(0, 3).map((g) => g.key)).toEqual(['Urgent', 'Major update', 'User impact']);
    expect(groups.reduce((n, g) => n + g.messages.length, 0)).toBe(sample.messages.length);
  });
  it('none mode is one headerless group; empty input gives no groups', () => {
    expect(groupMessages(sample.messages, 'none', sample.services, sample.tabDefs)).toHaveLength(1);
    expect(groupMessages([], 'service', sample.services, sample.tabDefs)).toHaveLength(0);
  });
});

describe('helpers', () => {
  it('svcLabel and htmlToText', () => {
    expect(svcLabel('Microsoft Teams')).toBe('Teams');
    expect(svcLabel('SharePoint Online')).toBe('SharePoint Online');
    expect(htmlToText('<p>A &amp; B</p><script>x()</script><b>C</b>')).toBe('A & B C');
    expect(htmlToText('<p>Run <code>Get-X</code> now.</p><ul><li>one</li><li>two</li></ul>')).toBe('Run Get-X now. one two');
    expect(htmlToText('<p>&amp;lt;b&amp;gt; &lt;i&gt;</p>')).toBe('&lt;b&gt; <i>');
    expect(htmlToText('<scr<script>x</script>ipt>alert(1)')).not.toMatch(/<script/i);
  });
  it('facetCounts counts every service a message lists', () => {
    const c = facetCounts([msg({ services: ['A', 'B'], service: 'A' }), msg({ id: 'MC2', services: ['B'], service: 'B' })], [], ['A', 'B']);
    expect(c.services).toEqual({ A: 1, B: 2 });
  });
});
