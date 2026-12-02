import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deriveTags, inTab, buildDocument, checkInvariants, ordinalIgnoreCase } from '../lib/evergreen-data.mjs';

const tags = (title, raw = [], category) => deriveTags({ title, tags: raw, category });

test('deriveTags: drops Microsoft "Major…" tags, keeps order, appends category', () => {
  assert.deepEqual(tags('x', ['Major change', 'Admin impact', 'User impact'], 'planForChange'),
    ['Admin impact', 'User impact', 'Plan for change']);
});

test('deriveTags: title keywords add Retirement / New feature once', () => {
  assert.deepEqual(tags('Retirement of X'), ['Retirement']);
  assert.deepEqual(tags('Deprecating Y'), ['Retirement']);
  assert.deepEqual(tags('End of support for Z'), ['Retirement']);
  assert.deepEqual(tags('Sunset of Y', ['Retirement']), ['Retirement']);
  assert.deepEqual(tags('Introducing X'), ['New feature']);
  assert.deepEqual(tags('X is now available', ['New feature']), ['New feature']);
});

test('deriveTags: "new" matches whole words only (not renew / newsletter)', () => {
  assert.deepEqual(tags('Action required to renew certificates'), []);
  assert.deepEqual(tags('Newsletter templates'), []);
  assert.deepEqual(tags('A new view for files'), ['New feature']);
});

test('inTab: urgent = high/critical severity or an act-by date', () => {
  const m = (o) => ({ severity: 'normal', isMajor: false, tags: [], actionRequired: null, ...o });
  assert.equal(inTab(m({ severity: 'high' }), 'critical-high'), true);
  assert.equal(inTab(m({ severity: 'critical' }), 'critical-high'), true);
  assert.equal(inTab(m({ actionRequired: '2027-01-01T00:00:00Z' }), 'critical-high'), true);
  assert.equal(inTab(m({}), 'critical-high'), false);
  assert.equal(inTab(m({ tags: ['Admin impact'] }), 'admin impact'), true);
});

test('ordinalIgnoreCase sorts like PowerShell OrdinalIgnoreCase', () => {
  assert.deepEqual(['Microsoft 365 Copilot', 'Microsoft 365 apps', 'Planner'].sort(ordinalIgnoreCase),
    ['Microsoft 365 apps', 'Microsoft 365 Copilot', 'Planner']);
});

test('buildDocument recomputes every derived field and passes the invariants', () => {
  const msg = (id, lastModified, o = {}) => ({
    id, title: id, service: 'B svc', services: ['B svc'], severity: 'normal', isMajor: false, tags: [],
    actionRequired: null, start: null, end: null, lastModified, body: '', url: 'https://example.invalid', ...o
  });
  const doc = buildDocument([
    msg('MC1', '2026-01-01T00:00:00Z'),
    msg('MC2', '2026-01-01T06:00:00+05:00', { isMajor: true, service: 'a svc', services: ['a svc', 'B svc'] })
  ], { generated: '2026-01-02T00:00:00Z', daysBack: 90 });
  assert.deepEqual(doc.messages.map((m) => m.id), ['MC2', 'MC1']); // 06:00+05:00 is 01:00Z: newer, sorts first
  assert.deepEqual(doc.services, ['a svc', 'B svc']);
  assert.equal(doc.meta.majorCount, 1);
  assert.deepEqual(checkInvariants(doc), []);
});

test('checkInvariants catches stale counts and missing services', () => {
  const doc = JSON.parse(readFileSync(new URL('../../samples/evergreen.sample.json', import.meta.url), 'utf8'));
  assert.deepEqual(checkInvariants(doc), []);
  doc.meta.totalMessages += 1;
  doc.tabDefs[0].count += 1;
  doc.services = doc.services.slice(1);
  const problems = checkInvariants(doc).join('\n');
  assert.match(problems, /totalMessages/);
  assert.match(problems, /tab "all"/);
  assert.match(problems, /missing from top-level services/);
});
