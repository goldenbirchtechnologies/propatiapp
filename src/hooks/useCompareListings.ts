'use client';

import { useEffect, useState } from 'react';
import { COMPARE_CHANGE_EVENT, MAX_COMPARE_LISTINGS, compareHref, readCompareIds, writeCompareIds } from '@/lib/compare-selection';

export function useCompareListings() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setIds(readCompareIds());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener(COMPARE_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(COMPARE_CHANGE_EVENT, sync);
    };
  }, []);

  const toggle = (id: string) => {
    const current = readCompareIds();
    if (!current.includes(id) && current.length >= MAX_COMPARE_LISTINGS) return false;
    const next = writeCompareIds(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setIds(next);
    return true;
  };

  const clear = () => setIds(writeCompareIds([]));

  return { ids, toggle, clear, href: compareHref(ids), max: MAX_COMPARE_LISTINGS };
}
