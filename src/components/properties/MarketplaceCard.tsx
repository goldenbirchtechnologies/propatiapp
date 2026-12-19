import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowUpRight,
  Bath,
  BedDouble,
  Building2,
  Camera,
  Check,
  Heart,
  MapPin,
  Maximize,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ListingArticle } from '@/components/listings/ListingArticle';
import { labelize, money, type Listing } from './marketplace';
import { listingPath } from './discovery-links';
import styles from './marketplace.module.css';

const transaction: Record<string, string> = {
  short_let: 'Short-let',
  sale: 'For sale',
  rent: 'For rent',
  share: 'Shared',
  commercial: 'Commercial',
};

function PropertySpecs({ listing }: { listing: Listing }) {
  const copyText = useTranslations();

  const regionTag = useLocale() + '-NG';

  const land = listing.propertyType === 'land';
  const stay = listing.listingType === 'short_let';
  const beds = stay ? listing.bedsCount || listing.beds : listing.beds;
  return (
    <div className={styles.specs}>
      {stay && listing.guestsCount > 0 && (
        <span>
          <Users />
          {listing.guestsCount} {listing.guestsCount === 1 ? 'guest' : 'guests'}
        </span>
      )}
      {!land && beds > 0 && (
        <span>
          <BedDouble />
          {beds} {beds === 1 ? 'bed' : 'beds'}
        </span>
      )}
      {!land && listing.baths > 0 && (
        <span>
          <Bath />
          {listing.baths} {listing.baths === 1 ? 'bath' : 'baths'}
        </span>
      )}
      {listing.sqm > 0 && (
        <span>
          <Maximize />
          {listing.sqm.toLocaleString(regionTag)} m²
        </span>
      )}
      {land && !listing.sqm && <span>{copyText('discovery.landSizeOnRequest')}</span>}
      {!land && listing.toilets > 0 && (
        <span>
          {listing.toilets} {listing.toilets === 1 ? 'toilet' : 'toilets'}
        </span>
      )}
    </div>
  );
}

export default function PropertyCard({
  listing,
  context,
  saved,
  onSave,
  compared,
  compareDisabled,
  onCompare,
  view,
}: {
  listing: Listing;
  context?: URLSearchParams;
  saved: boolean;
  onSave: () => void;
  compared: boolean;
  compareDisabled: boolean;
  onCompare: () => void;
  view: 'grid' | 'list';
}) {
  const copyText = useTranslations();
  const displayTitle = listing.title || copyText('discovery.propertyListing');

  const [imageFailed, setImageFailed] = useState(false);
  const href = listingPath(listing.id, context);
  const period =
    listing.listingType === 'sale' || listing.pricePeriod === 'total'
      ? 'total'
      : `/ ${listing.listingType === 'short_let' ? 'night' : listing.pricePeriod}`;
  const type = labelize(listing.propertyType);
  const hasPhoto = Boolean(listing.image && !imageFailed);

  return (
    <ListingArticle className={cn(styles.card, view === 'list' && styles.listCard)}>
      <div className={styles.photo} data-listing-photo>
        <Link href={href} aria-label={copyText('workflow.view', { value: displayTitle })}>
          {hasPhoto ? (
            <img
              src={listing.image}
              alt={displayTitle}
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Building2 size={32} aria-hidden="true" />
              {copyText('discovery.photosPending')}
            </span>
          )}
        </Link>
        <span className={styles.transaction}>
          {transaction[listing.listingType] || type}
          {listing.listingType === 'rent' && listing.furnished && copyText('discovery.furnished')}
        </span>
        <button
          type="button"
          className={styles.save}
          onClick={onSave}
          aria-pressed={saved}
          aria-label={saved ? copyText('discovery.removeFromSavedProperties') : copyText('discovery.saveProperty')}
        >
          <Heart size={19} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
        {hasPhoto && listing.imageCount > 1 && (
          <span className={styles.photoCount}>
            <Camera size={14} aria-hidden="true" />
            {listing.imageCount}
            <span className="sr-only"> photos</span>
          </span>
        )}
      </div>
      <div className={styles.details} data-listing-details>
        <div className={styles.priceRow}>
          <p>
            {money(listing.price)} <span>{period}</span>
          </p>
          {listing.verified && (
            <span className={styles.verified}>
              <ShieldCheck size={16} />
              {copyText('common.verified')}
            </span>
          )}
        </div>
        <h3>
          <Link href={href} title={displayTitle}>
            {displayTitle}
          </Link>
        </h3>
        <p className={styles.location}>
          <MapPin size={15} />
          <span className="truncate">
            {[listing.area, listing.state].filter(Boolean).join(', ') || listing.address}
          </span>
        </p>
        <PropertySpecs listing={listing} />
        <div className={styles.cardActions}>
          <button
            type="button"
            onClick={onCompare}
            disabled={compareDisabled}
            aria-pressed={compared}
            aria-label={compared ? copyText('discovery.removeNamed', { title: displayTitle }) : copyText('discovery.compareNamed', { title: displayTitle })}
            title={compareDisabled ? copyText('discovery.compareUpToFourProperties') : undefined}
          >
            {compared ? <Check size={16} /> : <Scale size={16} />}
            {compared ? copyText('workspace.added') : copyText('navigation.compare')}
          </button>
          <Link href={href}>
            {copyText('public.viewProperty')} <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
    </ListingArticle>
  );
}
