'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  Bath,
  BedDouble,
  Building2,
  Car,
  ChevronLeft,
  Ellipsis,
  Flag,
  Heart,
  Maximize,
  Phone,
  ShieldCheck,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import { PropertyGallery } from '@/components/properties/PropertyGallery';
import { labelize } from '@/components/properties/marketplace';
import { ListingShareDialog } from './listing-share-dialog';
import { RentalMedia } from './rental-media';
import { RentalPriorities } from './rental-priorities';
import { RentalPricing, useRentalLabels, type RentalUnit } from './rental-pricing';
import styles from './rental-detail.module.css';

type Rental = RentalUnit & {
  propertyType?: string;
  furnished?: boolean;
  parkingSpaces?: number;
  minimumStay?: number;
  amenities?: string[];
  rentalUnits?: RentalUnit[];
};

interface RentalDetailProps {
  listing: Rental;
  images: string[];
  location: string;
  origin: { href: string; context: URLSearchParams };
  certified: boolean;
  broker: { fullName?: string; phone?: string } | null;
  charges: [string, number][];
  saved: boolean;
  saving: boolean;
  onSave: () => void;
  onReport: () => void;
  compare: ReactNode;
  application?: string;
  workspace: ReactNode;
  contactName?: string | null;
  note: string;
  onNote: (value: string) => void;
  onAction: (action: 'inspection' | 'rental-application' | 'chat', draft?: string) => void;
  feedback: string;
  children: ReactNode;
}

function RentalToolbar({
  listing,
  images,
  location,
  origin,
  saved,
  saving,
  onSave,
  onReport,
}: Pick<
  RentalDetailProps,
  'listing' | 'images' | 'location' | 'origin' | 'saved' | 'saving' | 'onSave' | 'onReport'
>) {
  const t = useTranslations();
  const { rent } = useRentalLabels();
  const [stuck, setStuck] = useState(!images.length);
  const [active, setActive] = useState('');
  const nav = useRef<HTMLElement>(null);
  const sections = [
    ['rental-pricing', t('rentalDetail.pricing')],
    ['rental-costs', t('rentalDetail.calculator')],
    ['rental-about', t('rentalDetail.special')],
    ['rental-features', t('rentalDetail.features')],
    ['rental-location', t('rentalDetail.neighbourhood')],
  ];

  useEffect(() => {
    const update = () => {
      const hero = document.getElementById('rental-gallery');
      setStuck(!!hero && (!hero.querySelector('section') || hero.getBoundingClientRect().bottom < 74));
      const anchors = nav.current?.querySelectorAll<HTMLAnchorElement>('a[href^="#"]');
      let current = '';
      anchors?.forEach((a) => {
        const section = document.getElementById(a.hash.slice(1));
        if (section && section.getBoundingClientRect().top < 170) current = section.id;
      });
      setActive(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className={styles.toolbar} data-stuck={stuck}>
      <div className={styles.bar}>
        <Link href={origin.href} aria-label={t('portals.searchBack')} className={styles.back}>
          <ChevronLeft size={21} />
          <span>{t('portals.searchBack')}</span>
        </Link>
        <div className={styles.brand}>
          <PropatiBoxLogo size="md" textClassName={styles.wordmark} />
        </div>
        <div className={styles.tools}>
          <button
            type="button"
            aria-label={t(saved ? 'common.saved' : 'common.save')}
            aria-pressed={saved}
            disabled={saving}
            onClick={onSave}
          >
            <Heart size={21} fill={saved ? 'currentColor' : 'none'} />
            <span>{t(saved ? 'common.saved' : 'common.save')}</span>
          </button>
          <ListingShareDialog
            listingId={listing.id}
            title={listing.title}
            location={location}
            price={rent(listing)}
            image={images.find((url) => !/\.(mp4|webm|mov)(?:\?|$)/i.test(url))}
          >
            <button type="button" aria-label={t('common.share')}>
              <Upload size={21} />
              <span>{t('common.share')}</span>
            </button>
          </ListingShareDialog>
          <Menu.Root>
            <Menu.Trigger aria-label={t('discovery.moreActions')}>
              <Ellipsis size={23} />
            </Menu.Trigger>
            <Menu.Content className={styles.menu} sideOffset={8} align="end">
              <Menu.Item asChild>
                <a href="#rental-info">{t('discovery.listingInformation')}</a>
              </Menu.Item>
              <Menu.Item asChild>
                <a href="#rental-pricing">{t('discovery.costBreakdown')}</a>
              </Menu.Item>
              <Menu.Item onSelect={onReport}>
                <Flag size={17} />
                {t('propertyTools.reportListing')}
              </Menu.Item>
            </Menu.Content>
          </Menu.Root>
        </div>
      </div>
      <nav ref={nav} aria-label={t('discovery.listingInformation')} hidden={!stuck}>
        {sections.map(([id, label]) => (
          <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}>
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}

export function RentalDetail(props: RentalDetailProps) {
  const {
    listing,
    images,
    location,
    saved,
    saving,
    origin,
    onSave,
    onReport,
    certified,
    broker,
    charges,
    compare,
    onAction,
    application,
    note,
    onNote,
    contactName,
    feedback,
    workspace,
    children,
  } = props;
  const t = useTranslations();
  const { rent, availability } = useRentalLabels();
  const land = listing.propertyType === 'land';
  const phone = broker?.phone?.replace(/[^+0-9]/g, '');
  const [tip, setTip] = useState(true);
  const apply = application ? (
    <Link href={application} prefetch={false}>
      {t('portals.application')}
    </Link>
  ) : (
    <button type="button" onClick={() => onAction('rental-application')}>
      {t('discovery.apply')}
    </button>
  );
  const tour = (
    <button type="button" onClick={() => onAction('inspection')}>
      {t('rentalDetail.tour')}
    </button>
  );
  const message = (
    <button type="button" onClick={() => onAction('chat')}>
      {t('dashboard.message')}
    </button>
  );

  return (
    <div className={styles.panel} data-rental-detail>
      <RentalToolbar {...{ listing, images, location, origin, saved, saving, onSave, onReport }} />
      <div id="rental-gallery" className={styles.gallery}>
        <PropertyGallery
          images={images}
          title={listing.title}
          renderPreview={(preview) => <RentalMedia {...preview} />}
        />
      </div>
      <div className={styles.columns}>
        <div className={styles.main}>
          <section className={styles.intro}>
            <span className={styles.badge}>{t('public.forRent')}</span>
            <div className={styles.title}>
              <h1>{listing.title}</h1>
              {phone && (
                <a href={'tel:' + phone} aria-label={broker?.phone}>
                  <Phone size={20} fill="currentColor" />
                </a>
              )}
            </div>
            <p>{location || t('discovery.locationNotProvided')}</p>
            <div className={styles.byline}>
              <button type="button" onClick={() => onAction('chat')}>
                {broker?.fullName || t('listingActions.listingRepresentative')}
              </button>
              {phone && <a href={'tel:' + phone}>{broker?.phone}</a>}
              {certified && (
                <Link href="/verification">
                  {t('common.verified')} <ShieldCheck size={17} />
                </Link>
              )}
            </div>
            <div className={styles.actions}>
              {tour}
              {apply}
              {message}
            </div>
            <div className={styles.rent}>
              <Tag size={22} aria-hidden />
              <strong>{rent(listing)}</strong>
              {listing.availableFrom && <span>{availability(listing.availableFrom)}</span>}
            </div>
            <div className={styles.facts}>
              {listing.propertyType && (
                <span>
                  <Building2 />
                  {labelize(listing.propertyType)}
                </span>
              )}
              {!land && listing.bedrooms != null && (
                <span>
                  <BedDouble />
                  {listing.bedrooms} {t(listing.bedrooms === 1 ? 'discovery.bed' : 'common.beds')}
                </span>
              )}
              {!land && listing.bathrooms != null && (
                <span>
                  <Bath />
                  {listing.bathrooms} {t(listing.bathrooms === 1 ? 'discovery.bath' : 'discovery.baths')}
                </span>
              )}
              {Number(listing.sizeSqm) > 0 && (
                <span>
                  <Maximize />
                  {Number(listing.sizeSqm)} m²
                </span>
              )}
              {!land && !!listing.parkingSpaces && (
                <span>
                  <Car />
                  {listing.parkingSpaces} {t('common.parking')}
                </span>
              )}
            </div>
          </section>
          {workspace}
          {!land && <RentalPriorities amenities={listing.amenities} furnished={listing.furnished} parkingSpaces={listing.parkingSpaces} />}
          {tip && (
            <section className={styles.questions + ' ' + styles.suggestions}>
              <button
                type="button"
                className={styles.close}
                onClick={() => setTip(false)}
                aria-label={t('common.close')}
              >
                <X size={17} />
              </button>
              <h3>{t('rentalDetail.ask')}</h3>
              <div>
                <a href="#rental-costs">{t('discovery.costBreakdown')}</a>
                <button
                  type="button"
                  onClick={() => onAction('chat', t('rentalDetail.availableQuestion'))}
                >
                  {t('rentalDetail.availableQuestion')}
                </button>
                <button
                  type="button"
                  onClick={() => onAction('chat', t('rentalDetail.utilitiesQuestion'))}
                >
                  {t('rentalDetail.utilitiesQuestion')}
                </button>
              </div>
            </section>
          )}
          <RentalPricing
            listing={listing}
            context={origin.context}
            charges={charges}
            compare={compare}
          />
          {children}
        </div>
        <aside id="booking" className={styles.contact}>
          <label>
            {t('dashboard.message')}
            <textarea
              placeholder={t('rentalDetail.intro')}
              maxLength={1000}
              value={note}
              onChange={(e) => onNote(e.target.value)}
            />
          </label>
          <h3>{t('rentalDetail.contact')}</h3>
          <p>{contactName || t('rentalDetail.signIn')}</p>
          <button type="button" onClick={() => onAction('inspection')}>
            {t('common.scheduleInspection')}
          </button>
          <button
            type="button"
            onClick={() => onAction('chat', note.trim() || t('rentalDetail.availableQuestion'))}
          >
            {t('discovery.checkAvailability')}
          </button>
          {apply}
          <div className={styles.safety}>
            <ShieldCheck size={20} />
            <Link href="/verification">{t('navigation.howVerificationWorks')}</Link>
          </div>
        </aside>
      </div>
      {feedback && (
        <p role="status" className={styles.notice}>
          {feedback}
        </p>
      )}
    </div>
  );
}
