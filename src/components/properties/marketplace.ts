import { DISCOVERY_PORTALS, PORTALS } from '@/lib/portal-registry';

export type Category = 'all' | 'buy' | 'rent' | 'short-let' | 'commercial' | 'land' | 'featured';

export type Listing = {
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
  verified: boolean;
  imageCount: number;
  guestsCount: number;
  bedsCount: number;
  furnished?: boolean;
};

type ListingResult = Partial<Listing> & {
  bedrooms?: number;
  bathrooms?: number;
  sizeSqm?: number;
  coverImage?: string | null;
  images?: (string | { url: string })[];
  _count?: { images: number };
  verification?: { overallStatus: string } | null;
  guests_count?: number;
  beds_count?: number;
};

export const normalizeListing = (raw: ListingResult): Listing => ({
  id: String(raw.id ?? ''),
  title: raw.title || '',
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
  image:
    raw.coverImage ||
    (typeof raw.images?.[0] === 'string' ? raw.images[0] : raw.images?.[0]?.url) ||
    '',
  listingType: raw.listingType || 'rent',
  propertyType: raw.propertyType || '',
  verified: raw.verification?.overallStatus === 'certified',
  imageCount: Math.max(Number(raw._count?.images || 0), Number(raw.images?.length || 0)),
  guestsCount: Number(raw.guestsCount ?? raw.guests_count ?? 0),
  bedsCount: Number(raw.bedsCount ?? raw.beds_count ?? 0),
  furnished: Boolean(raw.furnished),
});

export type Filters = {
  query: string;
  location: string;
  propertyType: string;
  minPrice: string;
  maxPrice: string;
  pricePeriod: '' | 'month' | 'year';
  availability: '' | 'now';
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

export const categories = {
  all: { label: 'All properties', title: 'Properties', path: '/properties' },
  buy: { label: 'Buy', title: 'Homes for sale', path: PORTALS.homes.entryPath },
  rent: { label: 'Rent', title: 'Homes for rent', path: PORTALS.rentals.entryPath },
  'short-let': { label: 'Short-let', title: 'Short stays', path: PORTALS.shortlets.entryPath },
  commercial: { label: 'Commercial', title: 'Commercial spaces', path: '/properties/commercial' },
  land: { label: 'Land', title: 'Land for sale', path: '/properties/land' },
  featured: { label: 'Featured', title: 'Featured properties', path: '/properties/featured' },
} satisfies Record<Category, { label: string; title: string; path: string }>;

const residential = ['apartment', 'house', 'duplex'];
const commercial = ['office', 'shop', 'warehouse'];

export function propertyTypes(category: Category) {
  if (category === 'short-let') return residential;
  if (category === 'commercial') return commercial;
  if (category === 'land') return ['land'];
  return [...residential, 'land', ...commercial];
}

export const amenities = [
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

export const emptyFilters: Filters = {
  query: '',
  location: '',
  propertyType: 'all',
  minPrice: '',
  maxPrice: '',
  pricePeriod: '',
  availability: '',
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

export const money = (value: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(value);
export const labelize = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());

export function readFilters(params: URLSearchParams, category?: Category): Filters {
  const next = { ...emptyFilters };
  for (const key of Object.keys(emptyFilters) as (keyof Filters)[]) {
    const value = params.get(key);
    if (!value) continue;
    if (key === 'pricePeriod') {
      if ((!category || category === 'rent') && (value === 'month' || value === 'year')) next.pricePeriod = value;
    } else if (key === 'availability') {
      if ((!category || category === 'rent') && value === 'now') next.availability = value;
    } else if (key === 'amenities') next.amenities = value.split(',').filter(Boolean);
    else if (key === 'verifiedOnly' || key === 'instantBook' || key === 'titleReviewed')
      next[key] = value === 'true';
    else next[key] = value;
  }
  return next;
}

export function buildSearchParams(filters: Filters, sort = 'recommended') {
  const params = new URLSearchParams();
  for (const key of Object.keys(filters) as (keyof Filters)[]) {
    const value = filters[key];
    if (value === emptyFilters[key] || value === '' || (Array.isArray(value) && !value.length))
      continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  if (sort !== 'recommended') params.set('sort', sort);
  return params;
}

export function listingParams(category: Category, filters: Filters, sort: string, page: number) {
  const api = new URLSearchParams({ limit: '24', page: String(page) });
  if (category === 'commercial' || category === 'land' || category === 'featured') {
    api.set('collection', category);
  } else if (category !== 'all') {
    api.set('listingType', DISCOVERY_PORTALS[category].listingType);
  }
  const names: Partial<Record<keyof Filters, string>> = {
    query: 'q',
    guests: 'minGuests',
    beds: 'minBedrooms',
    baths: 'minBathrooms',
  };
  buildSearchParams(filters).forEach((value, key) => {
    if (key === 'furnished') api.set(key, String(value === 'furnished'));
    else api.set(names[key as keyof Filters] ?? key, value);
  });
  if (sort === 'price_asc' || sort === 'price_desc' || sort === 'newest') api.set('sortBy', sort);
  return api;
}

export function filterChips(filters: Filters) {
  const chips: { key: keyof Filters; label: string; clear: Partial<Filters> }[] = [];
  function add(
    key: keyof Filters,
    label: string,
    clear: Partial<Filters> = { [key]: emptyFilters[key] },
  ) {
    chips.push({ key, label, clear });
  }
  const { location, query, propertyType, minPrice, maxPrice, minSize, maxSize, checkIn, checkOut } =
    filters;
  if (location) add('location', location);
  if (query) add('query', query);
  if (filters.pricePeriod) add('pricePeriod', filters.pricePeriod === 'month' ? 'Monthly rent' : 'Annual rent');
  if (filters.availability) add('availability', 'Available now');
  if (propertyType !== 'all') add('propertyType', labelize(propertyType));
  if (minPrice || maxPrice) {
    const low = money(Number(minPrice));
    const high = money(Number(maxPrice));
    add(
      'minPrice',
      minPrice && maxPrice ? `${low} – ${high}` : minPrice ? `From ${low}` : `Up to ${high}`,
      { minPrice: '', maxPrice: '' },
    );
  }
  if (filters.beds !== 'any') add('beds', `${filters.beds}+ beds`);
  if (filters.baths !== 'any') add('baths', `${filters.baths}+ baths`);
  if (filters.verifiedOnly) add('verifiedOnly', 'Verified only');
  if (filters.titleReviewed) add('titleReviewed', 'Title reviewed');
  if (filters.furnished !== 'any') add('furnished', labelize(filters.furnished));
  if (minSize) add('minSize', `From ${minSize} m²`);
  if (maxSize) add('maxSize', `Up to ${maxSize} m²`);
  if (checkIn || checkOut)
    add('checkIn', [checkIn, checkOut].filter(Boolean).join(' – '), { checkIn: '', checkOut: '' });
  if (filters.guests !== '1') add('guests', `${filters.guests} guests`);
  if (filters.instantBook) add('instantBook', 'Instant booking');
  if (filters.amenities.length) add('amenities', filters.amenities.join(', '));
  return chips;
}

export function filterError(filters: Filters) {
  if (filters.maxPrice && Number(filters.maxPrice) <= 0)
    return 'Enter a maximum budget above zero.';
  if (filters.maxPrice && Number(filters.maxPrice) < Number(filters.minPrice))
    return 'Maximum budget must be at least the minimum budget.';
  if (filters.maxSize && Number(filters.maxSize) < Number(filters.minSize))
    return 'Maximum size must be at least the minimum size.';
  if (!!filters.checkIn !== !!filters.checkOut) return 'Choose both check-in and check-out dates.';
  if (filters.checkIn && filters.checkOut <= filters.checkIn)
    return 'Check-out must be after check-in.';
  return '';
}
