import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { ArrowUpRight, CalendarCheck, CalendarDays, Check, FileCheck2, House, LandPlot } from 'lucide-react';
import { categories, buildSearchParams, emptyFilters, type Filters } from './marketplace';
import styles from './marketplace.module.css';

type Props = {
  category: 'buy' | 'rent';
  filters: Filters;
  onApply: (next: Filters) => void;
};

export function relatedSearch(category: 'buy' | 'rent', filters: Filters) {
  const { location, query, propertyType, beds, baths, verifiedOnly } = filters;
  const params = buildSearchParams({ ...emptyFilters, location: location.trim(), query, propertyType, beds, baths, verifiedOnly });
  return categories[category].path + (params.size ? '?' + params : '');
}

export function PortalChoices({ category, filters, onApply }: Props) {
  const t = useTranslations('portals');
  const renting = category === 'rent';
  const options = renting ? [
    { key: 'pricePeriod', value: 'month', label: t('monthly'), Icon: CalendarDays },
    { key: 'pricePeriod', value: 'year', label: t('annual'), Icon: CalendarDays },
    { key: 'availability', value: 'now', label: t('available'), Icon: CalendarCheck },
  ] as const : [
    { key: 'propertyType', value: 'house', label: t('house'), Icon: House },
    { key: 'propertyType', value: 'land', label: t('land'), Icon: LandPlot },
    { key: 'titleReviewed', value: true, label: t('reviewed'), Icon: FileCheck2 },
  ] as const;
  return (
    <div className={styles.portalChoices} role="group" aria-label={renting ? t('rentals') : t('homes')}>
      {options.map(({ key, value, label, Icon }) => {
        const active = filters[key] === value;
        const Symbol = active ? Check : Icon;
        return (
          <button key={label} type="button" aria-pressed={active} onClick={() => {
            const next = { ...filters, [key]: active ? emptyFilters[key] : value };
            if (value === 'land' && !active) {
              next.beds = 'any';
              next.baths = 'any';
              next.furnished = 'any';
            }
            onApply(next);
          }}>
            <Symbol size={16} aria-hidden />{label}
          </button>
        );
      })}
      <Link href={relatedSearch(renting ? 'buy' : 'rent', filters)}>
        {renting ? t('moreHomes') : t('moreRentals')} <ArrowUpRight size={16} aria-hidden />
      </Link>
    </div>
  );
}
