import { CATEGORY_NAMES, filtersFromArgs, resolveServices } from './copilotArgs';
import { CATEGORY_NAMES as SCHEMA_CATEGORIES } from '../copilotComponents/evergreen/EvergreenCopilotComponentProperties';
import { localDate } from './model';

const SERVICES = ['Exchange Online', 'Microsoft 365 apps', 'Microsoft Entra', 'Microsoft Teams', 'Microsoft Teams Rooms', 'Planner', 'SharePoint Online'];

describe('resolveServices', () => {
  it('matches exact names, labels without "Microsoft", and case', () => {
    expect(resolveServices(['Microsoft Teams'], SERVICES).matched).toEqual(['Microsoft Teams']);
    expect(resolveServices(['teams'], SERVICES).matched).toEqual(['Microsoft Teams']); // exact label beats "Teams Rooms"
    expect(resolveServices(['ENTRA'], SERVICES).matched).toEqual(['Microsoft Entra']);
  });
  it('falls back to "contains" for partial names', () => {
    expect(resolveServices(['Exchange'], SERVICES).matched).toEqual(['Exchange Online']);
    expect(resolveServices(['sharepoint'], SERVICES).matched).toEqual(['SharePoint Online']);
  });
  it('reports what it could not match and ignores blanks', () => {
    expect(resolveServices(['Viva Engage', ' ', 'ex'], SERVICES)).toEqual({ matched: [], unmatched: ['Viva Engage', 'ex'] });
  });
});

describe('tool schema', () => {
  it('offers exactly the categories the mapper understands', () => {
    expect([...SCHEMA_CATEGORIES].sort()).toEqual([...CATEGORY_NAMES].sort());
  });
});

describe('filtersFromArgs', () => {
  it('returns empty filters for no arguments', () => {
    const r = filtersFromArgs(undefined, SERVICES);
    expect(r.filters).toEqual({ tabs: [], services: [], query: '', dateFrom: '', dateTo: '' });
    expect(r.messageId).toBeUndefined();
  });
  it('maps categories, ignoring unknown and duplicate names', () => {
    const r = filtersFromArgs({ categories: ['retirement', 'URGENT', 'nonsense', 'urgent', 'prevent-or-fix'] }, SERVICES);
    expect(r.filters.tabs).toEqual(['retirement', 'critical-high', 'prevent/fix issue']);
  });
  it('turns updatedWithinDays into a from-date', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    const expected = new Date(now.getTime()); expected.setDate(expected.getDate() - 30);
    expect(filtersFromArgs({ updatedWithinDays: 30 }, SERVICES, now).filters.dateFrom).toBe(localDate(expected.toISOString()));
    expect(filtersFromArgs({ updatedWithinDays: 0 }, SERVICES, now).filters.dateFrom).toBe('');
  });
  it('searches for unmatched services instead of dropping them', () => {
    const r = filtersFromArgs({ search: 'agents', services: ['Teams', 'Viva Engage'] }, SERVICES);
    expect(r.filters.services).toEqual(['Microsoft Teams']);
    expect(r.filters.query).toBe('agents Viva Engage');
    expect(r.unmatchedServices).toEqual(['Viva Engage']);
  });
  it('accepts only real MC ids', () => {
    expect(filtersFromArgs({ messageId: ' mc1234567 ' }, SERVICES).messageId).toBe('MC1234567');
    expect(filtersFromArgs({ messageId: 'MC12; DROP' }, SERVICES).messageId).toBeUndefined();
  });
});
