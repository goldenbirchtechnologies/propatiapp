'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  KeyRound,
  MapPin,
  Ruler,
  Search,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  amenities,
  categories,
  emptyFilters,
  filterError,
  labelize,
  propertyTypes,
  type Category,
  type Filters,
} from './marketplace';
import styles from './marketplace.module.css';

const locations = [
  'Lagos',
  'Lekki',
  'Victoria Island',
  'Ikoyi',
  'Ajah',
  'Ikeja',
  'Yaba',
  'Abuja',
  'Maitama',
  'Wuse',
  'Asokoro',
  'Port Harcourt',
  'Ibadan',
  'Benin City',
  'Enugu',
  'Kano',
];

function NumberField({
  value,
  onChange,
  placeholder,
  label,
  min = 0,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
  min?: number;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      step="any"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
    />
  );
}

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className={styles.field}>
      {icon}
      <span className={styles.fieldBody}>
        <span>{label}</span>
        {children}
      </span>
    </label>
  );
}

function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="flex gap-1.5">
        {['any', ...options].map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={styles.choice}
          >
            {option === 'any' ? 'Any' : option + '+'}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

type SearchProps = {
  tenant?: boolean;
  category: Category;
  applied: Filters;
  count: number;
  onApply: (filters: Filters) => void;
};

export default function MarketplaceSearch({ tenant, category, applied, count, onApply }: SearchProps) {
  const router = useRouter();
  const [filters, setFilters] = useState(applied);
  const [draft, setDraft] = useState(applied);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const stay = category === 'short-let';
  const land = category === 'land';
  const budget = stay ? 'Max per night' : category === 'rent' ? 'Max rent' : 'Max price';

  function apply(values: Filters) {
    const message = filterError(values);
    setError(message);
    if (message) return;
    const next = { ...values, location: values.location.trim(), query: values.query.trim() };
    setFilters(next);
    setOpen(false);
    onApply(next);
  }

  function fields(inSheet: boolean) {
    const values = inSheet ? draft : filters;
    function update<K extends keyof Filters>(key: K, value: Filters[K]) {
      setError('');
      (inSheet ? setDraft : setFilters)((prev) => ({ ...prev, [key]: value }));
    }
    const location = (
      <Field label={stay ? 'Destination' : 'Location'} icon={<MapPin />}>
        <input
          type="text"
          value={values.location}
          list="market-locations"
          placeholder="City or neighbourhood"
          onChange={(event) => update('location', event.target.value)}
        />
      </Field>
    );
    const type = (
      <Field label="Property type" icon={<Building2 />}>
        <select
          value={values.propertyType}
          onChange={(event) => update('propertyType', event.target.value)}
        >
          <option value="all">All types</option>
          {propertyTypes(category).map((key) => (
            <option key={key} value={key}>
              {labelize(key)}
            </option>
          ))}
        </select>
        <ChevronDown />
      </Field>
    );
    const dates = (
      <>
        <Field label="Check-in" icon={<CalendarDays />}>
          <input
            type="date"
            value={values.checkIn}
            onChange={(event) => update('checkIn', event.target.value)}
          />
        </Field>
        <Field label="Check-out" icon={<CalendarDays />}>
          <input
            type="date"
            value={values.checkOut}
            min={values.checkIn}
            onChange={(event) => update('checkOut', event.target.value)}
          />
        </Field>
        <Field label="Guests" icon={<Users />}>
          <select value={values.guests} onChange={(event) => update('guests', event.target.value)}>
            {Array.from({ length: 10 }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1} {index === 0 ? 'guest' : 'guests'}
              </option>
            ))}
          </select>
          <ChevronDown />
        </Field>
      </>
    );

    if (!inSheet)
      return (
        <>
          {location}
          <Field label="Category" icon={<KeyRound />}>
            <select
              value={category}
              onChange={(event) => {
                if (tenant) {
                  const next = new URLSearchParams({ category: event.target.value });
                  if (filters.location.trim()) next.set('location', filters.location.trim());
                  router.push('/dashboard/tenant/search?' + next);
                  return;
                }
                const path = categories[event.target.value as Category].path;
                const place = filters.location.trim();
                router.push(place ? `${path}?location=${encodeURIComponent(place)}` : path);
              }}
            >
              {Object.entries(categories).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDown />
          </Field>
          <div className={styles.extraFields}>
            {stay ? (
              dates
            ) : (
              <>
                {land ? (
                  <Field label="Min size (m²)" icon={<Ruler />}>
                    <NumberField
                      value={values.minSize}
                      onChange={(value) => update('minSize', value)}
                      placeholder="Any size"
                    />
                  </Field>
                ) : (
                  type
                )}
                <Field label={budget + ' (₦)'} icon={<Wallet />}>
                  <NumberField
                    min={1}
                    value={values.maxPrice}
                    onChange={(value) => update('maxPrice', value)}
                    placeholder="Any budget"
                  />
                </Field>
              </>
            )}
          </div>
        </>
      );

    return (
      <>
        {location}
        <Field label="Property name or keyword" icon={<Search />}>
          <input
            type="text"
            placeholder="Search titles and descriptions"
            value={draft.query}
            onChange={(event) => update('query', event.target.value)}
          />
        </Field>
        {!land && type}
        {stay && <div className={styles.dates}>{dates}</div>}
        <fieldset>
          <legend>
            {stay
              ? 'Nightly budget (₦)'
              : category === 'rent'
                ? 'Rent budget (₦)'
                : 'Price range (₦)'}
          </legend>
          <div className={styles.pair}>
            <NumberField
              label="Minimum price"
              value={draft.minPrice}
              placeholder="Min"
              onChange={(value) => update('minPrice', value)}
            />
            <NumberField
              label="Maximum price"
              value={draft.maxPrice}
              placeholder="Max"
              min={1}
              onChange={(value) => update('maxPrice', value)}
            />
          </div>
        </fieldset>
        {!land && (
          <Choices
            label="Bedrooms"
            value={draft.beds}
            onChange={(value) => update('beds', value)}
            options={['1', '2', '3', '4', '5']}
          />
        )}
        {!land && !stay && (
          <Choices
            label="Bathrooms"
            value={draft.baths}
            onChange={(value) => update('baths', value)}
            options={['1', '2', '3', '4']}
          />
        )}
        {!stay && (
          <fieldset>
            <legend>{land ? 'Land' : 'Property'} size (m²)</legend>
            <div className={styles.pair}>
              <NumberField
                label="Minimum size"
                value={draft.minSize}
                placeholder="Min"
                onChange={(value) => update('minSize', value)}
              />
              <NumberField
                label="Maximum size"
                value={draft.maxSize}
                placeholder="Max"
                min={1}
                onChange={(value) => update('maxSize', value)}
              />
            </div>
          </fieldset>
        )}
        {(category === 'rent' || category === 'all') && (
          <Field label="Furnishing">
            <select
              value={draft.furnished}
              onChange={(event) => update('furnished', event.target.value)}
            >
              <option value="any">Any furnishing</option>
              <option value="furnished">Furnished</option>
              <option value="unfurnished">Unfurnished</option>
            </select>
            <ChevronDown />
          </Field>
        )}
        <div className={styles.checks}>
          <label>
            <input
              type="checkbox"
              checked={draft.verifiedOnly}
              onChange={(event) => update('verifiedOnly', event.target.checked)}
            />
            Verified listings only
          </label>
          {category === 'buy' && (
            <label>
              <input
                type="checkbox"
                checked={draft.titleReviewed}
                onChange={(event) => update('titleReviewed', event.target.checked)}
              />
              Title reviewed
            </label>
          )}
          {stay && (
            <label>
              <input
                type="checkbox"
                checked={draft.instantBook}
                onChange={(event) => update('instantBook', event.target.checked)}
              />
              Instant booking
            </label>
          )}
        </div>
        <fieldset>
          <legend>Amenities</legend>
          <div className={styles.amenities}>
            {amenities.map((item) => (
              <label key={item}>
                <input
                  type="checkbox"
                  checked={draft.amenities.includes(item)}
                  onChange={(event) =>
                    update(
                      'amenities',
                      event.target.checked
                        ? [...draft.amenities, item]
                        : draft.amenities.filter((value) => value !== item),
                    )
                  }
                />
                {item}
              </label>
            ))}
          </div>
        </fieldset>
      </>
    );
  }

  return (
    <section className={styles.hero} aria-labelledby="market-heading">
      <datalist id="market-locations">
        {locations.map((place) => (
          <option key={place} value={place} />
        ))}
      </datalist>
      <div className={styles.container}>
        {!tenant && <nav aria-label="Breadcrumb" className={styles.crumbs}>
          <Link href="/">Home</Link>
          <ChevronRight />
          {category === 'all' ? (
            <span aria-current="page">Properties</span>
          ) : (
            <>
              <Link href="/properties">Properties</Link>
              <ChevronRight />
              <span aria-current="page">{categories[category].label}</span>
            </>
          )}
        </nav>}
        <h1 id="market-heading">
          {tenant ? 'Search properties' : <>{categories[category].title} <span>in Nigeria</span></>}
        </h1>
        <form
          className={styles.searchBar}
          data-stay={stay}
          role="search"
          aria-label="Property search"
          onSubmit={(event) => {
            event.preventDefault();
            apply(filters);
          }}
        >
          {fields(false)}
          <Sheet
            open={open}
            onOpenChange={(next) => {
              if (next) setDraft(filters);
              setOpen(next);
              setError('');
            }}
          >
            <SheetTrigger className={styles.filterTrigger}>
              <SlidersHorizontal size={18} />
              <span>Filters</span>
              {count > 0 && <b>{count}</b>}
            </SheetTrigger>
            <SheetContent className={`marketplace-page ${styles.sheet}`}>
              <SheetTitle>Filter properties</SheetTitle>
              <SheetDescription className="sr-only">
                Narrow your search, then select Show results.
              </SheetDescription>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  apply(draft);
                }}
              >
                <div className={styles.filters}>{fields(true)}</div>
                <div className={styles.sheetActions}>
                  {error && <p role="alert">{error}</p>}
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(emptyFilters);
                      setError('');
                    }}
                  >
                    Clear all
                  </button>
                  <button type="submit" className={styles.primary}>
                    <Check size={17} /> Show results
                  </button>
                </div>
              </form>
            </SheetContent>
          </Sheet>
          <button type="submit" className={styles.primary}>
            <Search size={19} />
            Search
          </button>
        </form>
        {!open && error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
