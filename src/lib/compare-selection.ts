export const MAX_COMPARE_LISTINGS = 4;
const STORAGE_KEY = 'propatibox:compare-listings';
export const COMPARE_CHANGE_EVENT = 'propatibox:compare-change';

export function normalizeCompareIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()))).slice(0, MAX_COMPARE_LISTINGS);
}

export function readCompareIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return normalizeCompareIds(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]'));
  } catch {
    return [];
  }
}

export function writeCompareIds(ids: string[]): string[] {
  const next = normalizeCompareIds(ids);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(COMPARE_CHANGE_EVENT));
    } catch {
      // Comparison still works in memory if browser storage is unavailable.
    }
  }
  return next;
}

export function compareHref(ids: string[]): string {
  const selected = normalizeCompareIds(ids);
  return selected.length ? `/compare?ids=${encodeURIComponent(selected.join(','))}` : '/compare';
}
