// Per-user preferences kept in the browser (no SharePoint lists in CE).

import type { GroupMode, SortMode } from './model';

const PREFIX = 'evergreen-ce:';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown): void {
  try { window.localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage blocked: ignore */ }
}

export interface ITheme { id: string; name: string; swatch: [string, string, string]; dark?: boolean; }

export const THEMES: ITheme[] = [
  { id: 'light', name: 'Light', swatch: ['#EEF2F7', '#1A428A', '#00263A'] },
  { id: 'dark', name: 'Dark', swatch: ['#00263A', '#3CB4E5', '#6ABF4B'], dark: true },
  { id: 'bauhaus', name: 'Bauhaus', swatch: ['#FBFAF4', '#1F52A6', '#D8321B'] },
  { id: 'glass', name: 'Glass', swatch: ['#cfe0fb', '#3B6FE0', '#17203A'] },
  { id: 'mono', name: 'Mono', swatch: ['#FFFFFF', '#111111', '#8A8A8A'] },
  { id: 'sepia', name: 'Sepia', swatch: ['#FBF5EA', '#9A6A2F', '#3B2F22'] },
  { id: 'terminal', name: 'Terminal', swatch: ['#0A130D', '#39FF88', '#4DFF88'], dark: true },
  { id: 'vaporwave', name: 'Vaporwave', swatch: ['#251748', '#FF6AD5', '#00E5D0'], dark: true }
];

export const isDarkTheme = (id: string): boolean => THEMES.some((t) => t.id === id && !!t.dark);

export const prefs = {
  theme: (fallback: string): string => {
    const id = read<string>('theme', fallback);
    return THEMES.some((t) => t.id === id) ? id : fallback;
  },
  setTheme: (id: string): void => write('theme', id),
  group: (): GroupMode => read<GroupMode>('group', 'service'),
  setGroup: (g: GroupMode): void => write('group', g),
  sort: (): SortMode => read<SortMode>('sort', 'newest'),
  setSort: (s: SortMode): void => write('sort', s),
  railCollapsed: (): boolean => read<boolean>('railCollapsed', false),
  setRailCollapsed: (v: boolean): void => write('railCollapsed', v),
  /**
   * "New since your last visit": returns the ids that are new compared with the ids seen
   * on the previous visit (all of them on a first visit) and records the current ids.
   */
  takeNewIds: (ids: string[], storeKey: string): Set<string> => {
    const seen = read<string[] | null>('seen:' + storeKey, null);
    write('seen:' + storeKey, ids);
    if (!seen) return new Set(ids);
    const prev = new Set(seen);
    return new Set(ids.filter((id) => !prev.has(id)));
  }
};
