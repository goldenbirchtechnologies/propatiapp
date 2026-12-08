import { describe, expect, it } from 'vitest';
import { compareHref, normalizeCompareIds } from '@/lib/compare-selection';

describe('comparison selection', () => {
  it('deduplicates selections and caps comparison at four listings', () => {
    expect(normalizeCompareIds(['a', 'b', 'a', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('builds a shareable comparison URL', () => {
    expect(compareHref(['listing-1', 'listing-2'])).toBe('/compare?ids=listing-1%2Clisting-2');
  });
});
