'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart, LayoutGrid, List, Scale, Search } from 'lucide-react';
import { useCompareListings } from '@/hooks/useCompareListings';
import PropertyCard from '@/components/properties/MarketplaceCard';
import type { Listing } from '@/components/properties/marketplace';
import styles from '@/components/properties/marketplace.module.css';

export default function TenantSavedPropertiesClient({
  initialSavedProperties,
  unavailableIds = [],
}: {
  initialSavedProperties: Listing[];
  unavailableIds?: string[];
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const compare = useCompareListings();
  const router = useRouter();
  const matches = initialSavedProperties.filter((item) =>
    [item.title, item.area, item.address, item.state]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    setNotice('Removing property…');
    try {
      const response = await fetch('/api/listings/' + id + '/save', { method: 'DELETE' });
      if (!response.ok || (await response.json()).saved !== false) throw new Error();
      const remaining = initialSavedProperties.filter((item) => item.id !== id);
      try {
        localStorage.setItem('propatibox:saved', JSON.stringify(remaining.map((item) => item.id)));
      } catch {
        /* Storage disabled */
      }
      setNotice('Property removed from saved properties.');
      router.refresh();
    } catch {
      setNotice('Couldn’t remove this property. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={['marketplace-page', styles.page, styles.tenant].join(' ')}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>{copyText('navigation.savedProperties')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Compare homes and revisit your shortlist.</p>
        </div>
        <Link className={styles.primary} href="/dashboard/tenant/search">
          <Search size={17} />
          Find properties
        </Link>
      </header>
      <div className={styles.toolbar}>
        <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl border border-border bg-card px-4 text-muted-foreground">
          <Search size={17} />
          <input
            aria-label="Search saved properties"
            type="search"
            value={query}
            placeholder="Search by property or area"
            className="min-w-0 flex-1 border-0 bg-transparent px-0 text-sm text-foreground"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className={styles.actions}>
          <Link href={compare.href} className={styles.compare}>
            <Scale size={18} />
            Compare ({compare.ids.length}/{compare.max})
          </Link>
          <div className={styles.views} role="group" aria-label={copyText('discovery.resultsView')}>
            <button
              aria-pressed={view === 'grid'}
              aria-label={copyText('workspace.gridView')}
              onClick={() => setView('grid')}
            >
              <LayoutGrid size={18} />
            </button>
            <button
              aria-pressed={view === 'list'}
              aria-label={copyText('workspace.listView')}
              onClick={() => setView('list')}
            >
              <List size={18} />
            </button>
          </div>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted-foreground" role="status">
        {notice || matches.length + (matches.length === 1 ? ' property' : ' properties')}
      </p>
      {!query.trim() && unavailableIds.map((id) => (
        <div key={id} className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2">
          <span className="text-sm text-muted-foreground">{copyText('common.unavailable')}</span>
          <button className="min-h-11 text-sm font-medium text-primary" disabled={busy} onClick={() => remove(id)}>
            {copyText('discovery.removeUnavailable')}
          </button>
        </div>
      ))}
      {matches.length ? (
        <div className={styles.results + (view === 'list' ? ' ' + styles.list : '')}>
          {matches.map((item) => (
            <PropertyCard
              key={item.id}
              listing={item}
              view={view}
              saved
              onSave={() => remove(item.id)}
              compared={compare.ids.includes(item.id)}
              compareDisabled={compare.ids.length >= compare.max && !compare.ids.includes(item.id)}
              onCompare={() => compare.toggle(item.id)}
            />
          ))}
        </div>
      ) : unavailableIds.length && !query.trim() ? null : (
        <section className="rounded-2xl border border-border bg-card px-6 py-16 text-center">
          <Heart className="mx-auto mb-4 text-primary" size={28} />
          <h2 className="text-lg">
            {initialSavedProperties.length ? 'No matching homes' : 'Your shortlist is empty'}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {initialSavedProperties.length
              ? 'Try a different name or area.'
              : 'Tap the heart on a property to save it here.'}
          </p>
          {initialSavedProperties.length > 0 && (
            <button className="mt-4 font-medium text-primary" onClick={() => setQuery('')}>
              {copyText('workspace.clearSearch')}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
