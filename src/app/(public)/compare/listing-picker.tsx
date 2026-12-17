'use client';

import { useTranslations } from 'next-intl';
import * as React from 'react';
import { Check, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MAX_COMPARE_LISTINGS } from '@/lib/compare-selection';
import { humanise, money, type ComparisonListing } from '@/lib/comparison';
import { cn } from '@/lib/utils';
import { ListingPhoto } from './comparison-grid';

type Result = Pick<ComparisonListing, 'id' | 'title' | 'coverImage' | 'address' | 'state' | 'price' | 'pricePeriod' | 'propertyType'>;
const field = 'h-10 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground';
const initial = { q: '', propertyType: '', location: '', minPrice: '', maxPrice: '', verificationTier: '', availability: '' };

export function ListingPicker({ ids, onAdd, onCancel }: {
  ids: string[];
  onAdd: (extra: string[]) => void;
  onCancel?: () => void;
}) {
  const copyText = useTranslations();

  const [filters, setFilters] = React.useState(initial);
  const [expanded, setExpanded] = React.useState(false);
  const [pending, setPending] = React.useState<string[]>([]);
  const [results, setResults] = React.useState<Result[]>([]);
  const [searching, setSearching] = React.useState(true);
  const [error, setError] = React.useState('');
  const full = ids.length + pending.length >= MAX_COMPARE_LISTINGS;
  const filterCount = Object.entries(filters).filter(([key, value]) => key !== 'q' && value).length;

  React.useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError('');
      const query = new URLSearchParams({ limit: '50' });
      Object.entries(filters).forEach(([key, value]) => {
        if (value) query.set(key, value);
      });
      try {
        const response = await fetch('/api/listings?' + query, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || copyText('discovery.searchFailed'));
        setResults(data.listings || []);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : copyText('discovery.searchFailed'));
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters]);

  function bind(key: keyof typeof initial) {
    return {
      value: filters[key],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const value = event.target.value;
        setFilters(current => ({ ...current, [key]: value }));
      },
    };
  }

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <input type="search" aria-label={copyText('discovery.nameReferenceOrAddress')} placeholder={copyText('discovery.searchListings')} {...bind('q')} className={cn(field, 'pl-9')} />
        </div>
        <Button variant="outline" size="lg" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
          <SlidersHorizontal /> {copyText('common.filters')} {filterCount > 0 && '(' + filterCount + ')'}
        </Button>
      </div>
      {expanded && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <label>{copyText('common.propertyType')}
            <select className={cn(field, 'mt-1')} {...bind('propertyType')}>
              <option value="">{copyText('common.allTypes')}</option>
              {['apartment', 'house', 'duplex', 'land', 'office', 'shop', 'warehouse'].map(x => <option key={x} value={x}>{humanise(x)}</option>)}
            </select>
          </label>
          <label>{copyText('common.location')}<input {...bind('location')} className={cn(field, 'mt-1')} placeholder={copyText('discovery.cityAreaOrState')} /></label>
          <label>{copyText('discovery.minimumPrice')}<input type="number" min="0" {...bind('minPrice')} className={cn(field, 'mt-1')} /></label>
          <label>{copyText('discovery.maximumPrice')}<input type="number" min="0" {...bind('maxPrice')} className={cn(field, 'mt-1')} /></label>
          <label>{copyText('discovery.verificationTier')}
            <select {...bind('verificationTier')} className={cn(field, 'mt-1')}>
              <option value="">{copyText('discovery.anyStatus')}</option>
              {['basic', 'verified', 'inspected', 'certified'].map(x => <option key={x} value={x}>{humanise(x)}</option>)}
            </select>
          </label>
          <label>{copyText('navigation.availability')}
            <select {...bind('availability')} className={cn(field, 'mt-1')}>
              <option value="">{copyText('discovery.anyActiveListing')}</option>
              <option value="now">{copyText('discovery.availableNow')}</option>
              <option value="upcoming">{copyText('discovery.upcoming')}</option>
            </select>
          </label>
        </div>
      )}
      <div className={cn('mt-4 overflow-y-auto border-y border-border', onCancel ? 'max-h-72' : 'max-h-[50dvh] min-h-[16rem] md:grid md:grid-cols-2 md:content-start md:gap-x-6 md:[&>p]:col-span-2')} aria-busy={searching}>
        {searching ? <p role="status" className="py-8 text-center text-sm">{copyText('discovery.loadingProperties')}</p>
          : error ? <p role="alert" className="py-6 text-sm text-destructive">{error}</p>
          : !results.length ? <p className="py-6 text-center text-sm">{copyText('discovery.noPropertiesMatchYourSearch')}</p>
          : results.map(listing => {
            const already = ids.includes(listing.id);
            const checked = already || pending.includes(listing.id);
            return (
              <button key={listing.id} aria-pressed={checked} disabled={already || (!checked && full)}
                onClick={() => setPending(current => checked ? current.filter(id => id !== listing.id) : [...current, listing.id])}
                className={cn('flex w-full items-center gap-3 border-b border-border p-2.5 text-left text-sm last:border-none hover:bg-muted focus-visible:-outline-offset-2 disabled:opacity-60', checked && 'bg-emerald-500/10')}>
                <ListingPhoto src={listing.coverImage} className="h-14 w-16 shrink-0 rounded-lg sm:w-20" />
                <span className="min-w-0 flex-1">
                  <strong className="block truncate font-semibold">{listing.title}</strong>
                  <span className="block truncate text-xs text-muted-foreground">{listing.address}, {listing.state}</span>
                  <span className="mt-1 block text-xs">{money(Number(listing.price))}{listing.pricePeriod && listing.pricePeriod !== 'total' && ' / ' + listing.pricePeriod} · {humanise(listing.propertyType)}</span>
                </span>
                <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border border-border', checked && 'border-primary bg-primary text-primary-foreground')}>
                  {checked ? <Check className="size-4" /> : <Plus className="size-4" />}
                </span>
              </button>
            );
          })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted-foreground" aria-live="polite">{ids.length + pending.length} of {MAX_COMPARE_LISTINGS} selected</span>
        {onCancel && <Button variant="outline" onClick={onCancel}>{copyText('common.cancel')}</Button>}
        <Button specular disabled={!pending.length} onClick={() => onAdd(pending)}>{onCancel ? copyText('discovery.addSelectedProperties') : copyText('discovery.compareSelected')}</Button>
      </div>
    </div>
  );
}
