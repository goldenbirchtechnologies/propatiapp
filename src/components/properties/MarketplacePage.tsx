'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  Check,
  ChevronDown,
  Filter,
  Heart,
  LayoutGrid,
  List,
  MapPin,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@clerk/nextjs';
import { useCompareListings } from '@/hooks/useCompareListings';

type Category = 'all' | 'buy' | 'rent' | 'short-let' | 'commercial' | 'land' | 'featured';

type Listing = {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  price: number;
  pricePeriod: string;
  beds: number;
  baths: number;
  toilets: number;
  sqm: number;
  image: string;
  listingType: string;
  propertyType: string;
  verificationTier: string;
  verified: boolean;
  imageCount: number;
  createdAt?: string;
  isFeatured: boolean;
  amenities: string[];
  guestsCount: number;
  bedsCount: number;
  furnished?: boolean;
  bookingModel?: string;
  minimumStay?: number;
};

type Filters = {
  query: string;
  location: string;
  propertyType: string;
  minPrice: string;
  maxPrice: string;
  beds: string;
  baths: string;
  minSize: string;
  maxSize: string;
  verifiedOnly: boolean;
  titleReviewed: boolean;
  furnished: string;
  checkIn: string;
  checkOut: string;
  guests: string;
  instantBook: boolean;
  amenities: string[];
};

type FilterChip = { key: keyof Filters; label: string };

const categoryConfig: Record<
  Category,
  { label: string; title: string; description: string; types?: string[] }
> = {
  all: {
    label: 'All properties',
    title: 'Find a property that feels right.',
    description: 'Discover properties for sale, rent and short-let across Nigeria.',
  },
  buy: {
    label: 'Buy',
    title: 'Properties for sale in Nigeria',
    description: 'Compare homes, land and investment properties with the details that matter.',
    types: ['sale'],
  },
  rent: {
    label: 'Rent',
    title: 'Find a place to call home',
    description: 'Explore homes and apartments available for residential occupancy.',
    types: ['rent'],
  },
  'short-let': {
    label: 'Short-let',
    title: 'Find your next stay',
    description: 'Search furnished accommodation by destination, dates and guests.',
    types: ['short_let'],
  },
  commercial: {
    label: 'Commercial',
    title: 'Find the right space for business',
    description: 'Discover offices, retail spaces, warehouses and other commercial property.',
    types: ['commercial'],
  },
  land: {
    label: 'Land',
    title: 'Find land for your next project',
    description: 'Explore land for investment, development and residential use.',
    types: ['sale'],
  },
  featured: {
    label: 'Featured',
    title: 'Exceptional properties worth discovering',
    description: 'A considered collection of standout properties on PropatiBox.',
  },
};

const categories: { href: string; key: Category }[] = [
  { href: '/properties', key: 'all' },
  { href: '/properties/buy', key: 'buy' },
  { href: '/properties/rent', key: 'rent' },
  { href: '/properties/short-let', key: 'short-let' },
];
const collections: { href: string; key: Category }[] = [
  { href: '/properties/land', key: 'land' },
  { href: '/properties/commercial', key: 'commercial' },
  { href: '/properties/featured', key: 'featured' },
];

const residentialTypes = ['apartment', 'house', 'duplex'];
const buyTypes = [...residentialTypes, 'land', 'office', 'shop', 'warehouse'];
const shortletTypes = ['apartment', 'house', 'duplex'];
const amenities = [
  'Wi-Fi',
  'Air conditioning',
  'Kitchen',
  'Swimming pool',
  'Gym',
  'TV / streaming',
  'Generator / inverter',
  'Parking',
  'Laundry',
  'Elevator',
];

const emptyFilters: Filters = {
  query: '',
  location: '',
  propertyType: 'all',
  minPrice: '',
  maxPrice: '',
  beds: 'any',
  baths: 'any',
  minSize: '',
  maxSize: '',
  verifiedOnly: false,
  titleReviewed: false,
  furnished: 'any',
  checkIn: '',
  checkOut: '',
  guests: '1',
  instantBook: false,
  amenities: [],
};

const money = (value: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(value);
const labelize = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());

const normalize = (raw: any): Listing => ({
  id: String(raw.id ?? ''),
  title: raw.title || 'Property listing',
  address: raw.address || raw.area || 'Nigeria',
  area: raw.area || '',
  state: raw.state || '',
  price: Number(raw.price || 0),
  pricePeriod:
    raw.pricePeriod ||
    (raw.listingType === 'short_let' ? 'night' : raw.listingType === 'sale' ? 'total' : 'year'),
  beds: Number(raw.bedrooms ?? 0),
  baths: Number(raw.bathrooms ?? 0),
  toilets: Number(raw.toilets ?? 0),
  sqm: Number(raw.sizeSqm ?? 0),
  image: raw.coverImage || raw.images?.[0]?.url || raw.images?.[0] || '',
  listingType: raw.listingType || 'rent',
  propertyType: raw.propertyType || '',
  verificationTier: raw.verificationTier || 'basic',
  verified: raw.verification?.overallStatus === 'certified',
  imageCount: Math.max(Number(raw._count?.images || 0), Number(raw.images?.length || 0)),
  createdAt: raw.createdAt,
  isFeatured: Boolean(raw.isFeatured),
  amenities: Array.isArray(raw.amenities) ? raw.amenities.map(String) : [],
  guestsCount: Number(raw.guestsCount ?? raw.guests_count ?? 0),
  bedsCount: Number(raw.bedsCount ?? raw.beds_count ?? 0),
  furnished: Boolean(raw.furnished),
  bookingModel: raw.bookingModel,
  minimumStay: Number(raw.minimumStay || 0),
});

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="block min-w-0 text-sm font-semibold text-[var(--market-text)]">
      <legend>{label}</legend>
      <div className="mt-2">{children}</div>
    </fieldset>
  );
}

function Input({
  value,
  onChange,
  placeholder,
  type = 'text',
  id,
  ariaLabel,
  list,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  id?: string;
  ariaLabel?: string;
  list?: string;
}) {
  return (
    <input
      id={id}
      list={list}
      aria-label={ariaLabel}
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      inputMode={type === 'number' ? 'numeric' : undefined}
      className="h-11 w-full rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] px-3 text-sm text-[var(--market-text)] outline-none transition placeholder:text-[var(--market-muted)] focus:border-[#08784f] focus:ring-2 focus:ring-[#08784f]/15"
    />
  );
}

function Select({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full appearance-none rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] px-3 pr-9 text-sm text-[var(--market-text)] outline-none focus:border-[#08784f] focus:ring-2 focus:ring-[#08784f]/15"
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--market-muted)]"
      />
    </div>
  );
}

function FilterFields({
  category,
  filters,
  setFilter,
}: {
  category: Category;
  filters: Filters;
  setFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
}) {
  const isShortlet = category === 'short-let';
  const isBuy = category === 'buy' || category === 'land';
  const types = isShortlet
    ? shortletTypes
    : isBuy
      ? buyTypes
      : category === 'commercial'
        ? ['office', 'shop', 'warehouse']
        : buyTypes;

  return (
    <div className="space-y-5">
      <Field label={isShortlet ? 'Destination' : 'Location'}>
        <Input
          value={filters.location}
          onChange={(value) => setFilter('location', value)}
          placeholder={isShortlet ? 'City or neighbourhood' : 'City or area'}
          list="nigerian-locations"
        />
      </Field>
      <Field label={isBuy ? 'Purchase budget' : isShortlet ? 'Nightly budget' : category === 'rent' ? 'Rent budget' : 'Budget in naira'}>
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="number"
            value={filters.minPrice}
            onChange={(value) => setFilter('minPrice', value)}
            placeholder="Min ₦"
          />
          <Input
            type="number"
            value={filters.maxPrice}
            onChange={(value) => setFilter('maxPrice', value)}
            placeholder="Max ₦"
          />
        </div>
      </Field>
      <Field label="Property type">
        <Select value={filters.propertyType} onChange={(value) => setFilter('propertyType', value)}>
          <option value="all">All property types</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {labelize(type)}
            </option>
          ))}
        </Select>
      </Field>
      <details className="group rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] px-3 py-2">
        <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-sm font-semibold text-[var(--market-text)] [&::-webkit-details-marker]:hidden">
          More filters
          <ChevronDown
            aria-hidden="true"
            className="h-4 w-4 text-[var(--market-muted)] transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="space-y-5 pb-2 pt-4">
          {isShortlet && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Check-in">
                  <Input
                    type="date"
                    value={filters.checkIn}
                    onChange={(value) => setFilter('checkIn', value)}
                  />
                </Field>
                <Field label="Check-out">
                  <Input
                    type="date"
                    value={filters.checkOut}
                    onChange={(value) => setFilter('checkOut', value)}
                  />
                </Field>
              </div>
              <Field label="Guests">
                <Select value={filters.guests} onChange={(value) => setFilter('guests', value)}>
                  {Array.from({ length: 10 }, (_, index) => (
                    <option key={index + 1} value={String(index + 1)}>
                      {index + 1} {index === 0 ? 'guest' : 'guests'}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Bedrooms"><Select value={filters.beds} onChange={(value) => setFilter('beds', value)}><option value="any">Any</option>{['1', '2', '3', '4', '5'].map((number) => <option key={number} value={number}>{number}+</option>)}</Select></Field>
              <Field label="Booking">
                <Select
                  value={filters.instantBook ? 'instant' : 'any'}
                  onChange={(value) => setFilter('instantBook', value === 'instant')}
                >
                  <option value="any">Any booking mode</option>
                  <option value="instant">Instant booking</option>
                </Select>
              </Field>
              <Field label="Amenities">
                <div className="grid grid-cols-2 gap-2">
                  {amenities.map((amenity) => (
                    <label
                      key={amenity}
                      className="flex items-center gap-2 text-xs font-normal text-[var(--market-text)]"
                    >
                      <input
                        type="checkbox"
                        checked={filters.amenities.includes(amenity)}
                        onChange={(event) =>
                          setFilter(
                            'amenities',
                            event.target.checked
                              ? [...filters.amenities, amenity]
                              : filters.amenities.filter((item) => item !== amenity),
                          )
                        }
                        className="h-4 w-4 accent-[#08784f]"
                      />
                      {amenity}
                    </label>
                  ))}
                </div>
              </Field>
            </>
          )}
          {category !== 'land' && !isShortlet && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bedrooms">
                <Select value={filters.beds} onChange={(value) => setFilter('beds', value)}>
                  <option value="any">Any</option>
                  {['1', '2', '3', '4', '5'].map((number) => (
                    <option key={number} value={number}>
                      {number}+
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Bathrooms">
                <Select value={filters.baths} onChange={(value) => setFilter('baths', value)}>
                  <option value="any">Any</option>
                  {['1', '2', '3', '4'].map((number) => (
                    <option key={number} value={number}>
                      {number}+
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {(isBuy || category === 'rent' || category === 'all') && (
            <Field label={category === 'land' ? 'Land size (m²)' : 'Property size (m²)'}><div className="grid grid-cols-2 gap-3"><Input type="number" value={filters.minSize} onChange={(value) => setFilter('minSize', value)} placeholder="Min" /><Input type="number" value={filters.maxSize} onChange={(value) => setFilter('maxSize', value)} placeholder="Max" /></div></Field>
          )}
          {category === 'buy' && (
            <Field label="Documentation">
              <Select
                value={filters.titleReviewed ? 'documented' : 'any'}
                onChange={(value) => setFilter('titleReviewed', value === 'documented')}
              >
                <option value="any">Any documentation</option>
                <option value="documented">Documented listings</option>
              </Select>
            </Field>
          )}
          {(category === 'rent' || category === 'all') && (
            <Field label="Furnishing">
              <Select value={filters.furnished} onChange={(value) => setFilter('furnished', value)}>
                <option value="any">Any furnishing</option>
                <option value="furnished">Furnished</option>
                <option value="unfurnished">Unfurnished</option>
              </Select>
            </Field>
          )}
          {!isShortlet && <Field label="Amenities"><div className="grid grid-cols-2 gap-2">{amenities.map((amenity) => <label key={amenity} className="flex items-center gap-2 text-xs font-normal text-[var(--market-text)]"><input type="checkbox" checked={filters.amenities.includes(amenity)} onChange={(event) => setFilter('amenities', event.target.checked ? [...filters.amenities, amenity] : filters.amenities.filter((item) => item !== amenity))} className="h-4 w-4 accent-[#08784f]" />{amenity}</label>)}</div></Field>}
        </div>
      </details>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-[var(--market-border)] pt-4 text-sm font-semibold text-[var(--market-text)]">
        <input
          type="checkbox"
          checked={filters.verifiedOnly}
          onChange={(event) => setFilter('verifiedOnly', event.target.checked)}
          className="h-5 w-5 accent-[#08784f]"
        />
        <span>Verified listings only</span>
      </label>
    </div>
  );
}

function PropertyCard({
  listing,
  category,
  saved,
  onSave,
  compared,
  compareDisabled,
  onCompare,
  view,
}: {
  listing: Listing;
  category: Category;
  saved: boolean;
  onSave: () => void;
  compared: boolean;
  compareDisabled: boolean;
  onCompare: () => void;
  view: 'grid' | 'list';
}) {
  const shortlet = listing.listingType === 'short_let';
  const land = category === 'land' || listing.propertyType === 'land';
  const priceLabel = shortlet
    ? ' / night'
    : listing.listingType === 'sale'
      ? ' total'
      : listing.pricePeriod === 'month'
        ? ' / month'
        : ' / year';
  const listingHref = `/listings/${listing.id}`;
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className={cn('group overflow-hidden rounded-xl border border-[var(--market-border)] bg-[var(--market-surface)] transition duration-200 hover:border-[#08784f]/45 hover:shadow-[0_8px_22px_rgba(6,61,50,0.08)]', view === 'list' && 'sm:flex sm:min-h-56')}>
      <div className={cn('relative aspect-[3/2] overflow-hidden bg-[var(--market-soft)]', view === 'list' && 'sm:aspect-auto sm:w-64 sm:shrink-0')}>
        <Link
          href={listingHref}
          aria-label={`View ${listing.title}`}
          className="block h-full w-full"
        >
          {listing.image && !imageFailed ? (
            <img
              src={listing.image}
              alt={listing.title}
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 bg-[var(--market-soft)] text-[var(--market-muted)]">
              <Building2 aria-hidden="true" className="h-7 w-7 opacity-60" /><span className="text-xs font-medium">Photos pending</span>
            </div>
          )}
        </Link>
        {(shortlet || listing.listingType === 'commercial' || listing.listingType === 'sale' || listing.listingType === 'rent') && (
          <span className="absolute left-3 top-3 border border-white/40 bg-[#063d32]/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#f8fffb]">
            {shortlet ? 'Short-let' : listing.listingType === 'sale' ? 'For sale' : listing.listingType === 'rent' ? 'For rent' : 'Commercial'}
          </span>
        )}
        {listing.imageCount > 1 && <span className="absolute bottom-3 right-3 rounded-md bg-[#10251d]/80 px-2 py-1 text-xs font-semibold text-white">{listing.imageCount} photos</span>}
        <button
          type="button"
          onClick={onSave}
          aria-label={saved ? 'Remove from saved properties' : 'Save property'}
          aria-pressed={saved}
          className={cn(
            'absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-card/95 text-[var(--market-accent-strong)] transition hover:bg-[var(--market-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)] focus-visible:ring-offset-2',
            saved && 'text-[var(--market-accent)]',
          )}
        >
          <Heart aria-hidden="true" className={cn('h-5 w-5', saved && 'fill-current')} />
        </button>
      </div>
      <div className={cn('p-5', view === 'list' && 'sm:flex-1')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={listingHref}
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)] focus-visible:ring-offset-2"
            >
              <h3 className="line-clamp-2 text-base font-semibold leading-snug text-[var(--market-text)]">
                {listing.title}
              </h3>
            </Link>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--market-muted)]">
              <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="line-clamp-1">
                {[listing.area, listing.state].filter(Boolean).join(', ') || listing.address}
              </span>
            </p>
          </div>
          {listing.verified && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--market-pill)] px-2.5 py-1 text-xs font-semibold text-[var(--market-accent)]"
              title="PropatiBox certification completed"
            >
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              Verified
            </span>
          )}
        </div>
        <p className="mt-4 text-xl font-bold tabular-nums text-[var(--market-accent-strong)]">
          {money(listing.price)}
          <span className="ml-1 text-sm font-medium text-[var(--market-muted)]">{priceLabel}</span>
        </p>
        <div className="mt-4 flex min-h-6 flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--market-muted)]">
          {shortlet ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <Users aria-hidden="true" className="h-4 w-4" />
                {listing.guestsCount || '—'} {listing.guestsCount === 1 ? 'guest' : 'guests'}
              </span>
              <span>{listing.bedsCount || listing.beds || '—'} {(listing.bedsCount || listing.beds) === 1 ? 'bed' : 'beds'}</span>
            </>
          ) : land ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <Square aria-hidden="true" className="h-4 w-4" />
                {listing.sqm ? `${listing.sqm} sqm` : 'Land size on request'}
              </span>
              {listing.propertyType && <span>{labelize(listing.propertyType)}</span>}
            </>
          ) : (
            <>
              {listing.beds > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <BedDouble aria-hidden="true" className="h-4 w-4" />
                  {listing.beds} {listing.beds === 1 ? 'bed' : 'beds'}
                </span>
              )}
              {listing.baths > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Bath aria-hidden="true" className="h-4 w-4" />
                  {listing.baths} {listing.baths === 1 ? 'bath' : 'baths'}
                </span>
              )}
              {listing.sqm > 0 && <span>{listing.sqm} sqm</span>}
              {listing.toilets > 0 && <span>{listing.toilets} {listing.toilets === 1 ? 'toilet' : 'toilets'}</span>}
              {category === 'rent' && listing.furnished && <span>Furnished</span>}
            </>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <Link
            href={listingHref}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--market-accent)] hover:text-[var(--market-accent-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)] focus-visible:ring-offset-2"
          >
            View property
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
          <button type="button" onClick={onCompare} disabled={compareDisabled} aria-pressed={compared} aria-label={`${compared ? 'Remove' : 'Add'} ${listing.title} ${compared ? 'from' : 'to'} comparison`} title={compareDisabled ? 'Compare up to four properties' : undefined} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--market-border)] px-3 text-xs font-semibold text-[var(--market-accent-strong)] hover:bg-[var(--market-pill)] disabled:cursor-not-allowed disabled:opacity-50">
            <Scale aria-hidden="true" className="h-4 w-4" />{compared ? 'Added' : 'Compare'}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function MarketplacePage({
  initialCategory = 'all',
}: {
  initialCategory?: Category;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const params = useSearchParams();
  const pathCategory = pathname.includes('/properties/')
    ? pathname.split('/').pop()
    : initialCategory;
  const category = (
    pathCategory && pathCategory in categoryConfig ? pathCategory : 'all'
  ) as Category;
  const config = categoryConfig[category];
  const [listings, setListings] = useState<Listing[]>([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<Filters>({ ...emptyFilters });
  const [sort, setSort] = useState('recommended');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [saved, setSaved] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [compareNotice, setCompareNotice] = useState('');
  const compare = useCompareListings();
  const filtersTriggerRef = useRef<HTMLButtonElement>(null);
  const filtersCloseRef = useRef<HTMLButtonElement>(null);

  const appliedFilters = useMemo(() => {
    const next = { ...emptyFilters };
    const valid = Object.keys(emptyFilters);
    params.forEach((value, key) => {
      if (!valid.includes(key)) return;
      if (key === 'amenities') next.amenities = value.split(',').filter(Boolean);
      else if (key === 'verifiedOnly' || key === 'instantBook' || key === 'titleReviewed')
        (next as any)[key] = value === 'true';
      else (next as any)[key] = value;
    });
    return next;
  }, [params]);
  useEffect(() => {
    setFilters(appliedFilters);
    setSort(params.get('sort') || 'recommended');
  }, [appliedFilters, params]);

  useEffect(() => {
    const page = Math.max(1, Number(params.get('page')) || 1);
    const api = new URLSearchParams({ limit: '24', page: String(page) });
    const query = params.get('query');
    if (query) api.set('q', query);
    if (categoryConfig[category].types?.[0] && category !== 'commercial' && category !== 'land')
      api.set('listingType', categoryConfig[category].types[0]);
    if (category === 'commercial' || category === 'land' || category === 'featured') api.set('collection', category);
    for (const [key, target] of [['location', 'location'], ['minSize', 'minSize'], ['maxSize', 'maxSize'], ['verifiedOnly', 'verifiedOnly'], ['titleReviewed', 'titleReviewed'], ['instantBook', 'instantBook'], ['checkIn', 'checkIn'], ['checkOut', 'checkOut'], ['amenities', 'amenities']] as const) if (params.get(key)) api.set(target, params.get(key)!);
    if (params.get('furnished') === 'furnished') api.set('furnished', 'true');
    if (params.get('furnished') === 'unfurnished') api.set('furnished', 'false');
    if (params.get('guests')) api.set('minGuests', params.get('guests')!);
    if (params.get('propertyType') && params.get('propertyType') !== 'all')
      api.set('propertyType', params.get('propertyType')!);
    if (params.get('minPrice')) api.set('minPrice', params.get('minPrice')!);
    if (params.get('maxPrice')) api.set('maxPrice', params.get('maxPrice')!);
    if (params.get('beds') && params.get('beds') !== 'any')
      api.set('minBedrooms', params.get('beds')!);
    if (params.get('baths') && params.get('baths') !== 'any') api.set('minBathrooms', params.get('baths')!);
    if (params.get('sort') === 'price_asc' || params.get('sort') === 'price_desc')
      api.set('sortBy', params.get('sort')!);
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetch(`/api/listings?${api}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => { setListings((data.listings || []).map(normalize)); setPagination(data.pagination || { page, total: 0, totalPages: 0 }); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    const stored = window.localStorage.getItem('propatibox:saved');
    if (stored) {
      try {
        setSaved(JSON.parse(stored));
      } catch {
        setSaved([]);
      }
    }
    return () => controller.abort();
  }, [category, params]);

  useEffect(() => {
    if (!filtersOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    window.requestAnimationFrame(() => filtersCloseRef.current?.focus());
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [filtersOpen]);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((previous) => ({ ...previous, [key]: value }));
  const buildSearchParams = (nextFilters: Filters, nextSort = sort) => {
    const next = new URLSearchParams();
    Object.entries(nextFilters).forEach(([key, value]) => {
      const shouldInclude = Array.isArray(value)
        ? value.length > 0
        : value !== '' && value !== 'any' && value !== 'all' && value !== false && value !== '1';
      if (shouldInclude) next.set(key, Array.isArray(value) ? value.join(',') : String(value));
    });
    if (nextSort !== 'recommended') next.set('sort', nextSort);
    return next;
  };
  const applyUrl = (nextFilters = filters, nextSort = sort) => {
    const next = buildSearchParams(nextFilters, nextSort);
    router.replace(`${pathname}${next.toString() ? `?${next}` : ''}`, { scroll: false });
    setFiltersOpen(false);
  };
  const reset = () => {
    setFilters({ ...emptyFilters });
    setSort('recommended');
    router.replace(pathname, { scroll: false });
    setFiltersOpen(false);
  };

  const toggleSave = async (id: string) => {
    if (!isSignedIn) { router.push(`/sign-in?redirect_url=${encodeURIComponent(`/listings/${id}`)}`); return; }
    const previous = saved;
    const next = saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id];
    setSaved(next);
    window.localStorage.setItem('propatibox:saved', JSON.stringify(next));
    setSaveNotice(next.includes(id) ? 'Property saved' : 'Property removed from saved properties');
    try {
      const response = await fetch(`/api/listings/${id}/save`, { method: 'POST' });
      if (!response.ok) throw new Error('Save failed');
    } catch {
      setSaved(previous);
      window.localStorage.setItem('propatibox:saved', JSON.stringify(previous));
      setSaveNotice('We could not update saved properties. Try again.');
    }
    window.setTimeout(() => setSaveNotice(''), 2500);
  };

  const toggleCompare = (id: string) => {
    const selected = compare.ids.includes(id);
    if (!compare.toggle(id)) {
      setCompareNotice(`You can compare up to ${compare.max} properties. Remove one to add another.`);
      return;
    }
    setCompareNotice(selected ? 'Property removed from comparison' : 'Property added to comparison');
  };

  const filtered = listings;

  const activeFilters = useMemo<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    if (appliedFilters.location) chips.push({ key: 'location', label: appliedFilters.location });
    if (appliedFilters.query) chips.push({ key: 'query', label: `Search: ${appliedFilters.query}` });
    if (appliedFilters.titleReviewed) chips.push({ key: 'titleReviewed', label: 'Title reviewed' });
    if (appliedFilters.propertyType !== 'all')
      chips.push({ key: 'propertyType', label: labelize(appliedFilters.propertyType) });
    if (appliedFilters.minPrice || appliedFilters.maxPrice)
      chips.push({
        key: 'minPrice',
        label: `${appliedFilters.minPrice ? money(Number(appliedFilters.minPrice)) : 'Any'} – ${appliedFilters.maxPrice ? money(Number(appliedFilters.maxPrice)) : 'Any'}`,
      });
    if (appliedFilters.beds !== 'any') chips.push({ key: 'beds', label: `${appliedFilters.beds}+ beds` });
    if (appliedFilters.baths !== 'any') chips.push({ key: 'baths', label: `${appliedFilters.baths}+ baths` });
    if (appliedFilters.verifiedOnly) chips.push({ key: 'verifiedOnly', label: 'Verified only' });
    if (appliedFilters.furnished !== 'any')
      chips.push({ key: 'furnished', label: labelize(appliedFilters.furnished) });
    if (appliedFilters.minSize) chips.push({ key: 'minSize', label: `${appliedFilters.minSize}+ m²` });
    if (appliedFilters.checkIn && appliedFilters.checkOut) chips.push({ key: 'checkIn', label: `${appliedFilters.checkIn} to ${appliedFilters.checkOut}` });
    if (appliedFilters.amenities.length) chips.push({ key: 'amenities', label: `${appliedFilters.amenities.length} amenities` });
    return chips;
  }, [appliedFilters]);

  const clearFilter = (key: keyof Filters) => {
    const next = { ...appliedFilters };
    if (key === 'verifiedOnly' || key === 'instantBook' || key === 'titleReviewed') next[key] = false;
    else if (key === 'propertyType') next.propertyType = 'all';
    else if (key === 'minPrice') {
      next.minPrice = ''; next.maxPrice = '';
    } else if (key === 'checkIn') { next.checkIn = ''; next.checkOut = ''; }
    else if (key === 'beds' || key === 'baths' || key === 'furnished') next[key] = 'any';
    else if (key === 'amenities') next.amenities = [];
    else (next as any)[key] = '';
    setFilters(next); applyUrl(next);
  };

  const sortOptions =
    category === 'short-let'
      ? [
          ['recommended', 'Recommended'],
          ['price_asc', 'Price per night: low to high'],
          ['price_desc', 'Price per night: high to low'],
        ]
      : category === 'buy' || category === 'land'
        ? [
            ['recommended', 'Recommended'],
            ['price_asc', 'Price: low to high'],
            ['price_desc', 'Price: high to low'],
            ['newest', 'Newest listings'],
          ]
        : [
            ['recommended', 'Recommended'],
            ['price_asc', category === 'rent' ? 'Rent: low to high' : 'Price: low to high'],
            ['price_desc', category === 'rent' ? 'Rent: high to low' : 'Price: high to low'],
            ['newest', 'Newest listings'],
          ];
  const resultLabel = category === 'short-let' ? (pagination.total === 1 ? 'short-let property' : 'short-let properties') : category === 'rent' ? (pagination.total === 1 ? 'rental property' : 'rental properties') : category === 'buy' ? (pagination.total === 1 ? 'property for sale' : 'properties for sale') : (pagination.total === 1 ? 'property' : 'properties');
  const goToPage = (page: number) => { const next = new URLSearchParams(params.toString()); if (page <= 1) next.delete('page'); else next.set('page', String(page)); router.replace(`${pathname}${next.toString() ? `?${next}` : ''}`, { scroll: true }); };

  return (
    <div className="marketplace-page min-h-screen bg-[var(--market-canvas)] text-[var(--market-text)]">
      <datalist id="nigerian-locations">{['Lagos', 'Lekki', 'Victoria Island', 'Ikoyi', 'Ajah', 'Ikeja', 'Yaba', 'Abuja', 'Maitama', 'Wuse', 'Asokoro', 'Port Harcourt', 'Ibadan', 'Benin City', 'Enugu', 'Kano'].map((place) => <option key={place} value={place} />)}</datalist>
      <section className="border-b border-[#0d5a48] bg-[var(--market-hero)] text-[#f8fffb]">
        <div className="mx-auto max-w-7xl px-4 pb-7 pt-7 sm:px-6 lg:px-8 lg:pb-8 lg:pt-8">
          <div className="max-w-3xl">
            <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.035em] text-[#f8fffb] sm:text-4xl">
              {config.title}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#c4ddd4]">{config.description}</p>
          </div>
          <form
            className="mt-5 rounded-xl bg-[var(--market-surface)] p-2 shadow-[0_6px_18px_rgba(0,0,0,0.08)]"
            onSubmit={(event) => {
              event.preventDefault();
              applyUrl();
            }}
          >
            <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap">
              <div className="flex min-w-0 flex-1 items-center gap-3 px-3 lg:flex-[1_1_280px]">
                <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--market-accent)]" />
                <label htmlFor="property-search" className="sr-only">
                  Search by city, area, or property name
                </label>
                <input
                  id="property-search"
                  value={filters.query}
                  onChange={(event) => setFilter('query', event.target.value)}
                  placeholder="Search by city, area, or property name"
                  className="h-12 w-full bg-transparent text-base text-[var(--market-text)] outline-none placeholder:text-[var(--market-muted)]"
                />
              </div>
              <div className="min-w-0 border-t border-[var(--market-border)] px-2 pt-2 lg:w-[210px] lg:border-l lg:border-t-0 lg:pt-0"><Input value={filters.location} onChange={(value) => setFilter('location', value)} placeholder="City or area" ariaLabel="Search location" list="nigerian-locations" /></div>
              <div className="min-w-0 border-t border-[var(--market-border)] px-2 pt-2 lg:w-[160px] lg:border-l lg:border-t-0 lg:pt-0"><Input type="number" value={filters.maxPrice} onChange={(value) => setFilter('maxPrice', value)} placeholder="Max budget ₦" ariaLabel="Maximum budget in naira" /></div>
              {category === 'short-let' && (
                <div className="grid grid-cols-2 gap-2 lg:w-[320px]">
                  <Input
                    type="date"
                    value={filters.checkIn}
                    onChange={(value) => setFilter('checkIn', value)}
                    id="hero-check-in"
                    ariaLabel="Check-in date"
                  />
                  <Input
                    type="date"
                    value={filters.checkOut}
                    onChange={(value) => setFilter('checkOut', value)}
                    id="hero-check-out"
                    ariaLabel="Check-out date"
                  />
                </div>
              )}
              <button
                type="submit"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#08784f] px-6 text-sm font-semibold text-[#f8fffb] transition hover:bg-[#065b43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#82f5c1] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                Search
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => { if (window.matchMedia('(max-width: 1023px)').matches) setFiltersOpen(true); else document.getElementById('marketplace-filters')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm font-semibold text-[var(--market-accent-strong)] hover:underline"><SlidersHorizontal className="h-4 w-4" />Advanced</button>
            </div>
          </form>
        </div>
      </section>
      <div className="border-b border-[var(--market-border)] bg-[var(--market-surface)]">
        <nav
          aria-label="Transaction type"
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8"
        >
          {categories.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={category === item.key ? 'page' : undefined}
              className={cn(
                'whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)] focus-visible:ring-offset-2',
                category === item.key
                  ? 'border-[#08784f] text-[var(--market-accent-strong)]'
                  : 'border-transparent text-[var(--market-muted)] hover:text-[var(--market-accent)]',
              )}
            >
              {categoryConfig[item.key].label}
            </Link>
          ))}
        </nav>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 border-t border-[var(--market-border)] px-4 py-3 sm:px-6 lg:px-8"><span className="mr-1 text-xs font-semibold text-[var(--market-muted)]">Explore</span>{collections.map((item) => <Link key={item.key} href={item.href} aria-current={category === item.key ? 'page' : undefined} className={cn('rounded-md px-3 py-1.5 text-xs font-semibold transition-colors', category === item.key ? 'bg-[var(--market-pill)] text-[var(--market-accent-strong)]' : 'text-[var(--market-muted)] hover:bg-[var(--market-soft)]')}>{categoryConfig[item.key].label}</Link>)}<span className="mx-1 hidden h-5 w-px bg-[var(--market-border)] sm:block" />{(category === 'short-let' ? shortletTypes : category === 'commercial' ? ['office', 'shop', 'warehouse'] : category === 'land' ? ['land'] : buyTypes).map((type) => <Link key={type} href={`${pathname}?propertyType=${type}`} aria-current={params.get('propertyType') === type ? 'true' : undefined} className={cn('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', params.get('propertyType') === type ? 'bg-[#064e3b] text-white' : 'text-[var(--market-muted)] hover:bg-[var(--market-soft)]')}>{labelize(type)}</Link>)}</div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <aside id="marketplace-filters" className="hidden w-64 shrink-0 lg:sticky lg:top-[5.5rem] lg:block">
            <div className="rounded-xl border border-[var(--market-border)] bg-[var(--market-surface)] p-5">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--market-border)] pb-4">
                <div>
                  <p className="text-base font-semibold text-[var(--market-text)]">Refine results</p>
                  <p className="mt-1 text-sm leading-5 text-[var(--market-muted)]">
                    Start with the essentials. Add more filters when you need them.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={reset}
                  className="min-h-11 shrink-0 px-1 text-sm font-semibold text-[var(--market-accent)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)]"
                >
                  Clear
                </button>
              </div>
              <div className="pt-5">
                <FilterFields category={category} filters={filters} setFilter={setFilter} />
                <button
                  type="button"
                  onClick={() => applyUrl()}
                  className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#08784f] px-4 text-sm font-semibold text-[#f8fffb] hover:bg-[#065b43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)] focus-visible:ring-offset-2"
                >
                  <Check aria-hidden="true" className="h-4 w-4" />
                  Apply filters
                </button>
              </div>
            </div>
          </aside>
          <section aria-labelledby="results-heading" className="min-w-0 flex-1">
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 id="results-heading" className="text-lg font-semibold text-[var(--market-text)]">
                  {loading ? 'Finding properties' : `${pagination.total} ${resultLabel} found`}
                </h2>
                <p className="mt-1 text-sm text-[var(--market-muted)]">
                  Compare price, location, space, and verification status.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={compare.href} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] px-3 text-sm font-semibold text-[var(--market-accent-strong)] hover:bg-[var(--market-pill)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)]"><Scale aria-hidden="true" className="h-4 w-4" />Compare{compare.ids.length > 0 ? ` (${compare.ids.length}/${compare.max})` : ''}</Link>
                <button
                  type="button"
                  ref={filtersTriggerRef}
                  onClick={() => setFiltersOpen(true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] px-3 text-sm font-semibold text-[var(--market-text)] lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)]"
                >
                  <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-[var(--market-accent)]" />
                  Filters
                  {activeFilters.length > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#08784f] px-1 text-xs font-bold text-[#f8fffb]">
                      {activeFilters.length}
                    </span>
                  )}
                </button>
                <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] px-3 text-sm">
                  <ArrowDownUp aria-hidden="true" className="h-4 w-4 text-[var(--market-accent)]" />
                  <span className="hidden text-[var(--market-muted)] sm:inline">Sort</span>
                  <select
                    aria-label="Sort properties"
                    value={sort}
                    onChange={(event) => {
                      const nextSort = event.target.value;
                      setSort(nextSort);
                      const next = buildSearchParams(appliedFilters, nextSort);
                      router.replace(`${pathname}${next.toString() ? `?${next}` : ''}`, {
                        scroll: false,
                      });
                    }}
                    className="bg-transparent font-medium text-[var(--market-text)] outline-none"
                  >
                    {sortOptions.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <div role="group" aria-label="Results view" className="flex rounded-lg border border-[var(--market-border)] bg-[var(--market-surface)] p-1"><button type="button" onClick={() => setView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'} className={cn('grid h-9 w-9 place-items-center rounded-md', view === 'grid' ? 'bg-[var(--market-soft)] text-[var(--market-accent-strong)]' : 'text-[var(--market-muted)]')}><LayoutGrid className="h-4 w-4" /></button><button type="button" onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'} className={cn('grid h-9 w-9 place-items-center rounded-md', view === 'list' ? 'bg-[var(--market-soft)] text-[var(--market-accent-strong)]' : 'text-[var(--market-muted)]')}><List className="h-4 w-4" /></button></div>
              </div>
            </div>
            {activeFilters.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center gap-2" aria-label="Active filters">
                <span className="mr-1 text-sm font-semibold text-[var(--market-text)]">Filters</span>
                {activeFilters.map((chip) => (
                  <button
                    key={`${chip.key}-${chip.label}`}
                    type="button"
                    onClick={() => clearFilter(chip.key)}
                    className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[var(--market-border)] bg-[var(--market-pill)] px-3 text-xs font-semibold text-[var(--market-accent)] hover:bg-[var(--market-pill)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)]"
                  >
                    {chip.label}
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={reset}
                  className="min-h-9 px-1 text-xs font-semibold text-[var(--market-accent)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)]"
                >
                  Clear all
                </button>
              </div>
            )}
            {loading ? (
              <div
                className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
                aria-label="Loading properties"
              >
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="h-[390px] animate-pulse rounded-xl bg-[var(--market-soft)]" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-xl border border-[var(--market-border)] bg-[var(--market-surface)] p-12 text-center">
                <RefreshCw aria-hidden="true" className="mx-auto h-8 w-8 text-[var(--market-accent)]" />
                <h3 className="mt-4 text-lg font-semibold text-[var(--market-text)]">
                  We couldn&apos;t load properties right now.
                </h3>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--market-muted)]">
                  Check your connection and try again.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#08784f] px-4 text-sm font-semibold text-[#f8fffb] hover:bg-[#065b43]"
                >
                  Try again
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-xl border border-[var(--market-border)] bg-[var(--market-surface)] p-12 text-center">
                <Search aria-hidden="true" className="mx-auto h-8 w-8 text-[var(--market-accent)]" />
                <h3 className="mt-4 text-lg font-semibold text-[var(--market-text)]">
                  No matching properties found.
                </h3>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--market-muted)]">
                  Try a wider location or remove one filter.
                </p>
                <button
                  type="button"
                  onClick={reset}
                  className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-[var(--market-border)] px-4 text-sm font-semibold text-[var(--market-text)] hover:bg-[var(--market-canvas)]"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className={cn('grid gap-5', view === 'grid' ? 'sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1')}>
                {filtered.map((listing) => (
                  <PropertyCard
                    key={listing.id}
                    listing={listing}
                    category={category}
                    view={view}
                    saved={saved.includes(listing.id)}
                    onSave={() => toggleSave(listing.id)}
                    compared={compare.ids.includes(listing.id)}
                    compareDisabled={compare.ids.length >= compare.max && !compare.ids.includes(listing.id)}
                    onCompare={() => toggleCompare(listing.id)}
                  />
                ))}
              </div>
            )}
            {!loading && !error && pagination.totalPages > 1 && <nav aria-label="Results pages" className="mt-8 flex items-center justify-center gap-3"><button type="button" disabled={pagination.page <= 1} onClick={() => goToPage(pagination.page - 1)} className="min-h-11 rounded-md border border-[var(--market-border)] bg-[var(--market-surface)] px-4 text-sm font-semibold text-[var(--market-accent-strong)] disabled:opacity-40">Previous</button><span className="text-sm text-[var(--market-muted)]">Page {pagination.page} of {pagination.totalPages}</span><button type="button" disabled={pagination.page >= pagination.totalPages} onClick={() => goToPage(pagination.page + 1)} className="min-h-11 rounded-md border border-[var(--market-border)] bg-[var(--market-surface)] px-4 text-sm font-semibold text-[var(--market-accent-strong)] disabled:opacity-40">Next</button></nav>}
          </section>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {saveNotice || compareNotice}
      </p>
      {filtersOpen && (
        <div
          className="fixed inset-0 z-[60] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-filters-heading"
        >
          <button
            type="button"
            aria-label="Close filters"
            onClick={() => setFiltersOpen(false)}
            className="absolute inset-0 bg-[#063d32]/45"
          />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl bg-[var(--market-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--market-border)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Filter aria-hidden="true" className="h-4 w-4 text-[var(--market-accent)]" />
                <h2 id="mobile-filters-heading" className="text-base font-semibold text-[var(--market-text)]">
                  Filter properties
                </h2>
              </div>
              <button
                ref={filtersCloseRef}
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                className="grid h-11 w-11 place-items-center rounded-full border border-[var(--market-border)] text-[var(--market-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--market-accent)]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <FilterFields category={category} filters={filters} setFilter={setFilter} />
            </div>
            <div className="border-t border-[var(--market-border)] bg-[var(--market-surface)] p-4">
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={reset}
                  className="min-h-12 flex-1 rounded-lg border border-[var(--market-border)] text-sm font-semibold text-[var(--market-text)]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => applyUrl()}
                  className="min-h-12 flex-1 rounded-lg bg-[#08784f] text-sm font-semibold text-[#f8fffb]"
                >
                  Show results
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
