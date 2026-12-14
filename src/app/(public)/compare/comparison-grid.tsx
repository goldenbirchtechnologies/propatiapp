'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight, CalendarDays, ChevronDown, CircleCheck, Coins, FileText, House,
  ImageOff, Layers, LayoutGrid, MapPin, Plus, Scale, SlidersHorizontal, X, Zap,
} from 'lucide-react';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { humanise, isUnavailable, money, priceLabel, statusLabel, upfrontCost, type ComparisonListing, type ComparisonSection } from '@/lib/comparison';
import { comparisonGroups, lowestCosts, visibleListings } from './comparison-data';
import styles from './comparison.module.css';

const categories = {
  all: { label: 'All details', icon: LayoutGrid },
  Overview: { label: 'Overview', icon: House },
  'Financials & Payments': { label: 'Costs & fees', icon: Coins },
  'Legal & Title': { label: 'Legal & title', icon: Scale },
  'Physical Specifications': { label: 'Features', icon: Layers },
  'Utilities & Infrastructure': { label: 'Utilities', icon: Zap },
  'Tenancy & Lease Conditions': { label: 'Lease', icon: FileText },
  'Location & Neighbourhood': { label: 'Location', icon: MapPin },
  'Short-let Details': { label: 'Short-let', icon: CalendarDays },
};
type Category = ComparisonSection | 'all';
type Props = {
  listings: ComparisonListing[];
  onAdd?: () => void;
  onRemove?: (id: string) => void;
  onEvidence: (listing: ComparisonListing) => void;
};

const compactQuery = '(max-width: 1023px)';
function subscribeToWidth(notify: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function ListingPhoto({ src, className }: { src: string | null; className?: string }) {
  const [failed, setFailed] = React.useState('');
  return src && failed !== src ? (
    <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className={cn('object-cover', className)} />
  ) : (
    <span className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}>
      <ImageOff className="size-5" aria-hidden="true" />
      <span className="sr-only">No photo available</span>
    </span>
  );
}

function PropertySummary({ listing, lowest, onRemove, onEvidence }: Omit<Props, 'listings'> & {
  listing: ComparisonListing;
  lowest: ReturnType<typeof lowestCosts>;
}) {
  const href = '/listings/' + listing.id;
  const amount = money(listing.price);
  const lowPrice = listing.price === lowest.price;
  const lowUpfront = lowest.upfront !== undefined && upfrontCost(listing).total === lowest.upfront;
  return (
    <article className={styles.summary}>
      <div className={styles.photo}>
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block h-full">
          <ListingPhoto src={listing.coverImage} className="size-full" />
        </Link>
        {onRemove && (
          <button type="button" onClick={() => onRemove(listing.id)} aria-label={'Remove ' + listing.title + ' from comparison'}
            className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-white text-zinc-900 shadow-sm transition-colors hover:bg-zinc-100 sm:right-3 sm:top-3">
            <X className="size-4" />
          </button>
        )}
      </div>
      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.13em] text-muted-foreground sm:text-[11px]">
        {humanise(listing.propertyType || listing.listingType)}
      </p>
      <h2 className={styles.title}>
        <Link href={href} className="hover:text-primary hover:underline">{listing.title}</Link>
      </h2>
      <p className="mt-1.5 flex items-start gap-1 text-xs leading-5 text-muted-foreground sm:text-sm">
        <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {[listing.area || listing.city, listing.state].filter(Boolean).join(', ') || 'Location not provided'}
      </p>
      <div className="mt-2.5">
        <p className={styles.price}>
          <strong>{amount}</strong><span>{priceLabel(listing).slice(amount.length)}</span>
        </p>
        {lowPrice && <p className="mt-1 text-xs font-semibold text-primary">Lowest asking price</p>}
        {lowUpfront && <p className="mt-1 text-xs font-semibold text-primary">Lowest upfront cost · {money(lowest.upfront)}</p>}
      </div>
      <div className={styles.actions}>
        <Link href={href} aria-label={'View listing for ' + listing.title} className="font-semibold text-primary">
          View listing <ArrowUpRight className="size-4" />
        </Link>
        <button onClick={() => onEvidence(listing)} title="Documents and verification" aria-label={'Documents and verification for ' + listing.title} className="text-muted-foreground hover:text-foreground">
          <FileText className="size-4" /><span>Documents</span>
        </button>
      </div>
    </article>
  );
}

export function ComparisonGrid({ listings, onAdd, onRemove, onEvidence }: Props) {
  const compact = React.useSyncExternalStore(subscribeToWidth, () => window.matchMedia(compactQuery).matches, () => false);
  const [pair, setPair] = React.useState<string[]>([]);
  const [category, setCategory] = React.useState<Category>('all');
  const [collapsed, setCollapsed] = React.useState<ComparisonSection[]>([]);
  const [diffOnly, setDiffOnly] = React.useState(false);
  const [hideMissing, setHideMissing] = React.useState(false);
  const [showEvidence, setShowEvidence] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const toolbar = React.useRef<HTMLDivElement>(null);
  const shown = visibleListings(listings, pair, compact);
  const groups = comparisonGroups(shown, diffOnly && shown.length > 1, hideMissing);
  const active = groups.some(g => g.section === category) ? category : 'all';
  const visibleGroups = groups.filter(g => active === 'all' || g.section === active);
  const count = visibleGroups.reduce((sum, g) => sum + g.rows.length, 0);
  const options = [
    { id: 'all' as const, count: groups.reduce((sum, g) => sum + g.rows.length, 0) },
    ...groups.map(g => ({ id: g.section, count: g.rows.length })),
  ];
  const lowest = lowestCosts(shown);
  const pairMode = compact && listings.length > 2;

  // The public header occupies the first 4.5rem. Only repeat the names once
  // the listing summaries have scrolled out of view.
  React.useEffect(() => {
    if (!toolbar.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPinned(!entry.isIntersecting && entry.boundingClientRect.top < 72);
    }, { rootMargin: '-72px 0px 0px 0px' });
    observer.observe(toolbar.current);
    return () => observer.disconnect();
  }, []);

  function chooseCategory(next: Category) {
    setCategory(next);
    setCollapsed([]);
    if (pinned) toolbar.current?.scrollIntoView({ block: 'start' });
  }

  function reset() {
    setHideMissing(false);
    setDiffOnly(false);
    setShowEvidence(false);
    chooseCategory('all');
  }

  function changeColumn(index: number, id: string) {
    const next = shown.map(l => l.id);
    if (next[1 - index] === id) next[1 - index] = next[index];
    next[index] = id;
    setPair(next);
  }

  const categoryPicker = (
    <select aria-label="Compare by" className={styles.picker} value={active}
      onChange={event => chooseCategory(event.target.value as Category)}>
      {options.map(({ id, count }) => <option key={id} value={id}>{categories[id].label} ({count})</option>)}
    </select>
  );

  return (
    <div className={styles.comparison} style={{ '--count': shown.length } as React.CSSProperties}>
      {pairMode && (
        <div className={styles.columns}>
          <span className="hidden self-center text-sm font-semibold md:block">Compare two</span>
          {shown.map((listing, index) => (
            <div key={index} className={styles.cell}>
              <select className={styles.picker} value={listing.id} aria-label={'Property in column ' + (index + 1)}
                onChange={event => changeColumn(index, event.target.value)}>
                {listings.map((l, i) => <option key={l.id} value={l.id}>{i + 1}. {l.area && listings.filter(item => item.area === l.area).length === 1 ? l.area : l.title}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
      <section className={cn(styles.columns, pairMode && 'mt-3')} aria-label="Selected properties"
        style={shown.length === 1 && onAdd ? { '--count': 2 } as React.CSSProperties : undefined}>
        <nav aria-label="Comparison categories" className={styles.categories}>
          <h2 className="mb-3 px-2 text-lg font-semibold tracking-tight">Compare by</h2>
          {options.map(({ id, count }) => {
            const { icon: Icon, label } = categories[id];
            return (
              <button type="button" key={id} aria-pressed={id === active} onClick={() => chooseCategory(id)}>
                <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.75} />
                {label}
                <span className="ml-auto text-xs font-normal tabular-nums">{count}</span>
              </button>
            );
          })}
        </nav>
        {shown.map(listing => (
          <PropertySummary key={listing.id} listing={listing} lowest={lowest} onEvidence={onEvidence} onRemove={onRemove} />
        ))}
        {shown.length === 1 && onAdd && (
          <div className={styles.cell}>
            <button onClick={onAdd} className={cn(styles.photo, 'flex flex-col items-center justify-center gap-2 border border-dashed border-primary/50 px-3 text-sm font-semibold text-primary hover:border-primary')}>
              <Plus className="size-5" /> Add another property
            </button>
          </div>
        )}
      </section>
      <section aria-label="Property comparison" className="mt-5 border-t border-border">
        <div ref={toolbar} className="flex scroll-mt-24 flex-wrap items-center justify-between gap-x-5 gap-y-2 py-4">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            Property details <span className="ml-1 text-sm font-normal text-muted-foreground" aria-live="polite">({count})</span>
          </h2>
          <div className="order-last w-full md:hidden">{categoryPicker}</div>
          <div className="flex items-center gap-3 text-[13px] sm:gap-5 sm:text-sm">
            {shown.length > 1 && (
              <label className="flex cursor-pointer items-center gap-2">
                <Switch checked={diffOnly} onCheckedChange={setDiffOnly} className="data-[state=unchecked]:bg-zinc-300 dark:data-[state=unchecked]:bg-zinc-600" />
                Differences only
              </label>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger className="flex min-h-10 items-center gap-2 hover:text-primary">
                <SlidersHorizontal className="size-4" />Filters
                {(hideMissing || showEvidence) && <span className="font-semibold text-primary">({Number(hideMissing) + Number(showEvidence)})</span>}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 rounded-xl border border-border bg-card p-1.5 dark:bg-card">
                <DropdownMenuCheckboxItem checked={hideMissing} onCheckedChange={setHideMissing} onSelect={e => e.preventDefault()}>
                  Hide unavailable fields
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem checked={showEvidence} onCheckedChange={setShowEvidence} onSelect={e => e.preventDefault()}>
                  Show verification evidence
                </DropdownMenuCheckboxItem>
                <DropdownMenuItem className="mt-1 border-t border-border text-primary" onSelect={reset}>Reset filters</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {count > 0 ? (
          <>
            <div className={styles.sticky}>
              {pinned && (
                <div className={cn(styles.columns, styles.names)}>
                  <div className="hidden pr-3 md:block">{categoryPicker}</div>
                  {shown.map(listing => (
                    <div key={listing.id} className={styles.cell}>
                      <Link href={'/listings/' + listing.id} title={listing.title} className="line-clamp-2 font-semibold hover:underline">{listing.title}</Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <table className={styles.table} aria-label="Property comparison matrix">
              <colgroup>
                <col className={styles.rail} />
                {shown.map(listing => <col key={listing.id} />)}
              </colgroup>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Detail</th>
                  {shown.map(listing => <th scope="col" key={listing.id}>{listing.title}</th>)}
                </tr>
              </thead>
              {visibleGroups.map(({ section, rows }) => {
                if (rows.length === 0) return null;
                const closed = collapsed.includes(section);
                return (
                  <tbody key={section}>
                    <tr>
                      <th scope="rowgroup" colSpan={shown.length + 1} className={styles.section}>
                        <button aria-expanded={!closed} onClick={() => setCollapsed(current => closed ? current.filter(s => s !== section) : [...current, section])}>
                          <ChevronDown className={cn('size-4', closed && '-rotate-90')} />
                          {section}
                          <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{rows.length}</span>
                        </button>
                      </th>
                    </tr>
                    {!closed && rows.map(row => (
                      <tr className={styles.row} key={row.id}>
                        <th scope="row">{row.label}
                          {row.note && <span className="mt-1 block text-xs font-normal text-muted-foreground">{row.note}</span>}
                        </th>
                        {shown.map((listing, index) => {
                          const value = row.values[index];
                          const status = row.status?.(listing);
                          return (
                            <td key={listing.id} className={cn(isUnavailable(value) && 'text-muted-foreground')}>
                              {status === 'verified' ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-primary"><CircleCheck className="size-4" />{statusLabel(status)}</span>
                              ) : (
                                <>
                                  {row.id === 'listing-status' && listing.status === 'active' && <span className="mr-2 inline-block size-2 rounded-full bg-primary" />}
                                  {value}
                                </>
                              )}
                              {row.id === 'upfront' && <p className="mt-1 text-xs text-muted-foreground">{upfrontCost(listing).explanation}</p>}
                              {showEvidence && row.section === 'Legal & Title' && (
                                <button onClick={() => onEvidence(listing)} className="mt-1 block text-xs font-semibold text-primary hover:underline">Review evidence</button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </>
        ) : (
          <div className="rounded-xl bg-muted px-5 py-10 text-center text-sm">
            <p>No details match these filters.</p>
            <button className="mt-2 font-semibold text-primary hover:underline" onClick={reset}>Show all details</button>
          </div>
        )}
      </section>
    </div>
  );
}
