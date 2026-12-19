'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowDownUp, Calculator, ChevronDown, ChevronRight } from 'lucide-react';
import { money } from '@/components/properties/marketplace';
import { listingPath } from '@/components/properties/discovery-links';
import styles from './rental-detail.module.css';

export type RentalUnit = {
  id: string;
  title: string;
  bedrooms?: number | null;
  bathrooms?: number | null;
  sizeSqm?: number | string | null;
  availableFrom?: string | null;
  price: number | string;
  pricePeriod?: string | null;
};

export function rentalPeriod(period?: string | null) {
  return period === 'month' || period === 'monthly' ? 'month' : 'year';
}

export function useRentalLabels() {
  const t = useTranslations();
  const locale = useLocale() + '-NG';
  return {
    rent: (unit: RentalUnit) =>
      money(Number(unit.price)) +
      ' / ' +
      t(rentalPeriod(unit.pricePeriod) === 'month' ? 'rentalDetail.month' : 'rentalDetail.year'),
    availability: (date?: string | null) => {
      if (!date || !Number.isFinite(Date.parse(date))) return t('discovery.checkAvailability');
      return Date.parse(date) > Date.now()
        ? new Date(date).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
        : t('discovery.availableNow');
    },
  };
}

function UnitTable({
  listing,
  units,
  context,
}: {
  listing: RentalUnit;
  units: RentalUnit[];
  context: URLSearchParams;
}) {
  const t = useTranslations();
  const { availability, rent } = useRentalLabels();
  const [beds, setBeds] = useState<number | null>(null);
  const [ascending, setAscending] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const options = [listing, ...units];
  const choices = [
    ...new Set(options.map((unit) => unit.bedrooms).filter((n): n is number => typeof n === 'number')),
  ].sort((a, b) => a - b);
  const monthly = (unit: RentalUnit) =>
    Number(unit.price) / (rentalPeriod(unit.pricePeriod) === 'month' ? 1 : 12);
  const rows = options
    .filter((unit) => beds === null || unit.bedrooms === beds)
    .sort((a, b) => (monthly(a) - monthly(b)) * (ascending ? 1 : -1));
  const bedLabel = (n: number) => n + ' ' + t(n === 1 ? 'discovery.bed' : 'common.beds');

  return (
    <>
      {choices.length > 1 && (
        <div className={styles.filters}>
          {[null, ...choices].map((n) => (
            <button
              type="button"
              key={n ?? 'all'}
              aria-pressed={beds === n}
              onClick={() => {
                setBeds(n);
                setExpanded(false);
              }}
            >
              {n === null ? t('common.all') + ' (' + options.length + ')' : bedLabel(n)}
            </button>
          ))}
        </div>
      )}
      <div className={styles.unitTable}>
        <table>
          <thead>
            <tr>
              <th>{t('rentalDetail.unit')}</th>
              <th>{t('common.area')}</th>
              <th>{t('navigation.availability')}</th>
              <th aria-sort={ascending ? 'ascending' : 'descending'}>
                <button type="button" onClick={() => setAscending(!ascending)}>
                  {t('navigation.rent')} <ArrowDownUp size={14} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, expanded ? undefined : 5).map((unit) => (
              <tr key={unit.id}>
                <td>
                  {unit.id === listing.id ? (
                    <strong>{unit.title}</strong>
                  ) : (
                    <Link href={listingPath(unit.id, context)} prefetch={false}>
                      {unit.title} <ChevronRight size={15} />
                    </Link>
                  )}
                  <small>
                    {[
                      unit.bedrooms != null && bedLabel(unit.bedrooms),
                      unit.bathrooms != null &&
                        unit.bathrooms +
                          ' ' +
                          t(unit.bathrooms === 1 ? 'discovery.bath' : 'discovery.baths'),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </td>
                <td>{Number(unit.sizeSqm) > 0 ? Number(unit.sizeSqm) + ' m²' : '—'}</td>
                <td>{availability(unit.availableFrom)}</td>
                <td>{rent(unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 5 && (
        <button
          className={styles.textLink}
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {t(expanded ? 'discovery.showLess' : 'discovery.showMore')}
        </button>
      )}
    </>
  );
}

export function RentalPricing({
  listing,
  context,
  charges,
  compare,
}: {
  listing: RentalUnit & { rentalUnits?: RentalUnit[] };
  context: URLSearchParams;
  charges: [string, number][];
  compare: ReactNode;
}) {
  const t = useTranslations();
  const { rent, availability } = useRentalLabels();
  const [moving, setMoving] = useState('');
  const price = Number(listing.price);
  const total = price + charges.reduce((sum, [, amount]) => sum + Number(amount), 0);
  const extra = Math.max(0, Number(moving) || 0);

  return (
    <section className={styles.pricing} id="rental-pricing">
      <h2>{t('rentalDetail.pricing')}</h2>
      <div className={styles.compare}>{compare}</div>
      <div className={styles.estimate}>
        <span>
          <Calculator size={22} aria-hidden />
        </span>
        <div>
          <strong>{t('rentalDetail.pay')}</strong>
          <p>
            {t('rentalDetail.estimate')} <a href="#rental-costs">{t('rentalDetail.calculator')}</a>
          </p>
        </div>
      </div>
      {listing.rentalUnits?.length ? (
        <UnitTable listing={listing} units={listing.rentalUnits} context={context} />
      ) : (
        <dl className={styles.singleUnit}>
          <div>
            <dt>{t('navigation.rent')}</dt>
            <dd>{rent(listing)}</dd>
          </div>
          <div>
            <dt>{t('navigation.availability')}</dt>
            <dd>{availability(listing.availableFrom)}</dd>
          </div>
        </dl>
      )}
      <section id="rental-costs" className={styles.calculator}>
        <h3>{t('rentalDetail.calculator')}</h3>
        <dl>
          <div>
            <dt>
              {t(rentalPeriod(listing.pricePeriod) === 'month' ? 'portals.monthly' : 'portals.annual')}
            </dt>
            <dd>{money(price)}</dd>
          </div>
          {charges.map(([label, amount]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(Number(amount))}</dd>
            </div>
          ))}
          <div>
            <dt>{t('discovery.totalOfListedCosts')}</dt>
            <dd>{money(total)}</dd>
          </div>
        </dl>
        <details>
          <summary>
            {t('rentalDetail.moving')} <ChevronDown size={18} aria-hidden />
          </summary>
          <label>
            {t('rentalDetail.extra')}
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="0"
              value={moving}
              onChange={(event) => setMoving(event.target.value)}
            />
          </label>
          <div className={styles.total}>
            {t('discovery.totalCost')} <output>{money(total + extra)}</output>
          </div>
        </details>
        <p>{t('propertyTools.confirmAnyOtherChargesAndPaymentTermsWithThe')}</p>
      </section>
    </section>
  );
}
