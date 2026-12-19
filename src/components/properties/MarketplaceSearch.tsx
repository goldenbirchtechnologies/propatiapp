'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PortalChoices, relatedSearch } from './PortalChoices';
import { useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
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
import StaySearch from './StaySearch';
import { stayWindow } from '@/lib/domains/shortlets';
import { PORTALS } from '@/lib/portal-registry';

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
  const copyText = useTranslations();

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
            {option === 'any' ? copyText('workspace.any') : option + '+'}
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
  const copyText = useTranslations();

  const router = useRouter();
  const [filters, setFilters] = useState(applied);
  const [draft, setDraft] = useState(applied);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const stay = category === 'short-let';
  const portal = tenant ? null : category === 'buy' ? PORTALS.homes : category === 'rent' ? PORTALS.rentals : null;
  const land = category === 'land';
  const budget = stay ? 'Max per night' : category === 'rent' ? 'Max rent' : 'Max price';

  function apply(values: Filters) {
    const message = stay && (values.checkIn || values.checkOut) && !stayWindow(values.checkIn, values.checkOut).ok
      ? copyText('staySearch.invalid')
      : filterError(values);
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
      <Field label={stay ? copyText('discovery.destination') : copyText('common.location')} icon={<MapPin />}>
        <input
          type="text"
          value={values.location}
          list="market-locations"
          placeholder={copyText('public.cityOrNeighbourhood')}
          onChange={(event) => update('location', event.target.value)}
        />
      </Field>
    );
    const type = (
      <Field label={copyText('common.propertyType')} icon={<Building2 />}>
        <select
          value={values.propertyType}
          onChange={(event) => update('propertyType', event.target.value)}
        >
          <option value="all">{copyText('common.allTypes')}</option>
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
        <Field label={copyText('common.checkIn')} icon={<CalendarDays />}>
          <input
            type="date"
            value={values.checkIn}
            onChange={(event) => update('checkIn', event.target.value)}
          />
        </Field>
        <Field label={copyText('common.checkOut')} icon={<CalendarDays />}>
          <input
            type="date"
            value={values.checkOut}
            min={values.checkIn}
            onChange={(event) => update('checkOut', event.target.value)}
          />
        </Field>
        <Field label={copyText('navigation.guests')} icon={<Users />}>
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
          <Field label={copyText('common.category')} icon={<KeyRound />}>
            <select
              value={category}
              onChange={(event) => {
                if (tenant) {
                  const next = new URLSearchParams({ category: event.target.value });
                  if (filters.location.trim()) next.set('location', filters.location.trim());
                  router.push('/dashboard/tenant/search?' + next);
                  return;
                }
                  const target = event.target.value as Category;
                  if (portal && (target === 'buy' || target === 'rent')) {
                    router.push(relatedSearch(target, filters));
                    return;
                  }
                  const path = categories[target].path;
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
                  <Field label={copyText('discovery.minSizeM')} icon={<Ruler />}>
                    <NumberField
                      value={values.minSize}
                      onChange={(value) => update('minSize', value)}
                      placeholder={copyText('discovery.anySize')}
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
                    placeholder={copyText('public.anyBudget')}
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
        <Field label={copyText('discovery.propertyNameOrKeyword')} icon={<Search />}>
          <input
            type="text"
            placeholder={copyText('discovery.searchTitlesAndDescriptions')}
            value={draft.query}
            onChange={(event) => update('query', event.target.value)}
          />
        </Field>
        {!land && type}
        {stay && <div className={styles.dates}>{dates}</div>}
        <fieldset>
          <legend>
            {stay
              ? copyText('discovery.nightlyBudget')
              : category === 'rent'
                ? copyText('discovery.rentBudget')
                : copyText('discovery.priceRange')}
          </legend>
          <div className={styles.pair}>
            <NumberField
              label={copyText('discovery.minimumPrice2')}
              value={draft.minPrice}
              placeholder="Min"
              onChange={(value) => update('minPrice', value)}
            />
            <NumberField
              label={copyText('public.maximumPrice')}
              value={draft.maxPrice}
              placeholder={copyText('workspace.max')}
              min={1}
              onChange={(value) => update('maxPrice', value)}
            />
          </div>
        </fieldset>
        {!land && (
          <Choices
            label={copyText('common.bedrooms')}
            value={draft.beds}
            onChange={(value) => update('beds', value)}
            options={['1', '2', '3', '4', '5']}
          />
        )}
        {!land && !stay && (
          <Choices
            label={copyText('common.bathrooms')}
            value={draft.baths}
            onChange={(value) => update('baths', value)}
            options={['1', '2', '3', '4']}
          />
        )}
        {!stay && (
          <fieldset>
            <legend>{land ? copyText('navigation.land') : copyText('common.property')} {copyText('discovery.sizeM')}</legend>
            <div className={styles.pair}>
              <NumberField
                label={copyText('discovery.minimumSize')}
                value={draft.minSize}
                placeholder="Min"
                onChange={(value) => update('minSize', value)}
              />
              <NumberField
                label={copyText('discovery.maximumSize')}
                value={draft.maxSize}
                placeholder={copyText('workspace.max')}
                min={1}
                onChange={(value) => update('maxSize', value)}
              />
            </div>
          </fieldset>
        )}
        {(category === 'rent' || category === 'all') && (
          <Field label={copyText('common.furnishing')}>
            <select
              value={draft.furnished}
              onChange={(event) => update('furnished', event.target.value)}
            >
              <option value="any">{copyText('discovery.anyFurnishing')}</option>
              <option value="furnished">{copyText('common.furnished')}</option>
              <option value="unfurnished">{copyText('discovery.unfurnished')}</option>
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
            {copyText('discovery.verifiedListingsOnly')}
          </label>
          {category === 'buy' && (
            <label>
              <input
                type="checkbox"
                checked={draft.titleReviewed}
                onChange={(event) => update('titleReviewed', event.target.checked)}
              />
              {copyText('discovery.titleReviewed')}
            </label>
          )}
          {stay && (
            <label>
              <input
                type="checkbox"
                checked={draft.instantBook}
                onChange={(event) => update('instantBook', event.target.checked)}
              />
              {copyText('discovery.instantBooking')}
            </label>
          )}
        </div>
        <fieldset>
          <legend>{copyText('common.amenities')}</legend>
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

  const filterSheet = (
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
        <span>{copyText('common.filters')}</span>
        {count > 0 && <b>{count}</b>}
      </SheetTrigger>
      <SheetContent className={`marketplace-page ${styles.sheet}`}>
        <SheetTitle>{copyText('discovery.filterProperties')}</SheetTitle>
        <SheetDescription className="sr-only">
          {copyText('discovery.narrowYourSearchThenSelectShowResults')}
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
              {copyText('workspace.clearAll')}
            </button>
            <button type="submit" className={styles.primary}>
              <Check size={17} /> {copyText('discovery.showResults')}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );

  const suggestions = (
    <datalist id="market-locations">
      {locations.map(place => <option key={place} value={place} />)}
    </datalist>
  );

  if (stay && !tenant) {
    return (
      <StaySearch filters={filters} error={open ? '' : error} onApply={apply} locations={locations}
        onChange={values => { setFilters(values); setError(''); }}>
        {suggestions}
        {filterSheet}
      </StaySearch>
    );
  }

  return (
    <section className={styles.hero} data-portal={portal?.id} aria-labelledby="market-heading">
      {suggestions}
      <div className={styles.container}>
        {!tenant && <nav aria-label={copyText('workspace.breadcrumb')} className={styles.crumbs}>
          <Link href="/">{copyText('navigation.home')}</Link>
          <ChevronRight />
          {portal ? (
            <span aria-current="page">{portal.label}</span>
          ) : category === 'all' ? (
            <span aria-current="page">{copyText('navigation.properties')}</span>
          ) : (
            <>
              <Link href="/properties">{copyText('navigation.properties')}</Link>
              <ChevronRight />
              <span aria-current="page">{categories[category].label}</span>
            </>
          )}
        </nav>}
        <h1 id="market-heading">
          {tenant ? copyText('navigation.searchProperties') : <>
            {portal?.id === 'homes' ? copyText('discovery.homesForSale')
              : portal ? copyText('discovery.homesForRent') : categories[category].title}
            {' '}<span>{copyText('discovery.inNigeria')}</span>
          </>}
        </h1>
        {portal && (
          <Link
            href={portal.id === 'homes' ? '/mortgage-calculator' : '/verification'}
            className={styles.portalTool}
          >
            {portal.id === 'homes' ? copyText('publicInfo.calculator') : copyText('navigation.howVerificationWorks')}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        )}
        <form
          className={styles.searchBar}
          data-stay={stay}
          role="search"
          aria-label={copyText('discovery.propertySearch')}
          onSubmit={(event) => {
            event.preventDefault();
            apply(filters);
          }}
        >
          {fields(false)}
          {filterSheet}
          <button type="submit" className={styles.primary}>
            <Search size={19} />
            {copyText('navigation.search')}
          </button>
        </form>
        {!open && error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {portal && <PortalChoices category={portal.category} filters={filters} onApply={apply} />}
      </div>
    </section>
  );
}
