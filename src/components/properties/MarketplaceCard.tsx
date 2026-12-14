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
import { labelize, money, type Listing } from './marketplace';
import styles from './marketplace.module.css';

const transaction: Record<string, string> = {
  short_let: 'Short-let',
  sale: 'For sale',
  rent: 'For rent',
  share: 'Shared',
  commercial: 'Commercial',
};

function PropertySpecs({ listing }: { listing: Listing }) {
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
          {listing.sqm.toLocaleString('en-NG')} m²
        </span>
      )}
      {land && !listing.sqm && <span>Land size on request</span>}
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
  saved,
  onSave,
  compared,
  compareDisabled,
  onCompare,
  view,
}: {
  listing: Listing;
  saved: boolean;
  onSave: () => void;
  compared: boolean;
  compareDisabled: boolean;
  onCompare: () => void;
  view: 'grid' | 'list';
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const href = `/listings/${listing.id}`;
  const period =
    listing.listingType === 'sale' || listing.pricePeriod === 'total'
      ? 'total'
      : `/ ${listing.listingType === 'short_let' ? 'night' : listing.pricePeriod}`;
  const type = labelize(listing.propertyType);
  const hasPhoto = Boolean(listing.image && !imageFailed);

  return (
    <article className={cn(styles.card, view === 'list' && styles.listCard)}>
      <div className={styles.photo}>
        <Link href={href} aria-label={`View ${listing.title}`}>
          {hasPhoto ? (
            <img
              src={listing.image}
              alt={listing.title}
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Building2 size={32} aria-hidden="true" />
              Photos pending
            </span>
          )}
        </Link>
        <span className={styles.transaction}>
          {transaction[listing.listingType] || type}
          {listing.listingType === 'rent' && listing.furnished && ' · Furnished'}
        </span>
        <button
          type="button"
          className={styles.save}
          onClick={onSave}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from saved properties' : 'Save property'}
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
      <div className={styles.details}>
        <div className={styles.priceRow}>
          <p>
            {money(listing.price)} <span>{period}</span>
          </p>
          {listing.verified && (
            <span className={styles.verified}>
              <ShieldCheck size={16} />
              Verified
            </span>
          )}
        </div>
        <h3>
          <Link href={href} title={listing.title}>
            {listing.title}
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
            aria-label={`${compared ? 'Remove' : 'Add'} ${listing.title} ${compared ? 'from' : 'to'} comparison`}
            title={compareDisabled ? 'Compare up to four properties' : undefined}
          >
            {compared ? <Check size={16} /> : <Scale size={16} />}
            {compared ? 'Added' : 'Compare'}
          </button>
          <Link href={href}>
            View property <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
    </article>
  );
}
