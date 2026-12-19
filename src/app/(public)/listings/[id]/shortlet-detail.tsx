'use client';

import { type ComponentProps, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bath,
  BedDouble,
  Car,
  Check,
  CookingPot,
  DoorOpen,
  Droplets,
  Dumbbell,
  MessageSquare,
  ScrollText,
  ShieldCheck,
  Snowflake,
  Sofa,
  Tv,
  Users,
  WashingMachine,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { PropertyGallery, type GallerySection } from '@/components/properties/PropertyGallery';
import { AvailabilityCalendar } from '@/components/properties/AvailabilityCalendar';
import { ShortletBooking } from './shortlet-booking';
import { GuestReviews, ReviewScore, useStayReviews } from './stay-reviews';
import styles from './shortlet-detail.module.css';

export interface StayListing {
  id: string;
  title: string;
  area?: string;
  city?: string;
  state?: string;
  propertyStructure?: string;
  propertyType?: string;
  privacyType?: string;
  furnished?: boolean;
  minimumStay?: number;
  guestsCount?: number;
  bedrooms?: number;
  bedsCount?: number;
  bathrooms?: number;
  houseRules?: unknown;
  safetyDisclosures?: unknown;
  hotelRooms?: HotelRoom[];
}

export interface HotelRoom {
  id: string;
  unitNumber: string;
  name?: string;
  type?: string;
  unitCategory?: string;
  bedrooms?: number;
  bathrooms?: number;
  guestsCount?: number;
  price?: number;
  images?: string[];
}

interface Props extends ComponentProps<typeof ShortletBooking> {
  listing: StayListing;
  header: ReactNode;
  images: string[];
  overviewImages?: string[];
  certified: boolean;
  host: { fullName?: string; avatarUrl?: string } | null;
  hostRole: string;
  onMessage: () => void;
  onSignIn?: () => void;
  amenities: string[];
  onAmenities: () => void;
  children: ReactNode;
  more: ReactNode;
  feedback: string;
  selectedRoomId?: string;
  onRoomSelect?: (room: HotelRoom) => void;
}

const amenityIcons: [RegExp, LucideIcon][] = [
  [/wi-?fi|internet|fibre/i, Wifi],
  [/air[ _-]?condition|^ac$/i, Snowflake],
  [/power|electric|inverter|generator/i, Zap],
  [/kitchen|cooking/i, CookingPot],
  [/pool|beach/i, Waves],
  [/park|garage/i, Car],
  [/security|cctv|gate/i, ShieldCheck],
  [/gym|fitness/i, Dumbbell],
  [/tv|streaming/i, Tv],
  [/laundry|washer|washing/i, WashingMachine],
  [/water|borehole/i, Droplets],
];

function label(value: string) {
  const text = value.replace(/_/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function StayRules({ listing }: { listing: StayListing }) {
  const t = useTranslations();
  const names: Record<string, string> = {
    exterior_security_camera_present: t('stayDetail.camera'),
    noise_decibel_monitor_present: t('stayDetail.noise'),
    weapons_on_property: t('stayDetail.weapons'),
  };
  function lines(data: unknown): string[] {
    if (typeof data === 'string') return [data];
    if (!data || typeof data !== 'object') return [];
    return Object.entries(data).flatMap(([key, value]) => {
      if (typeof value === 'boolean') {
        return [(names[key] || label(key)) + ' · ' + t(value ? 'common.yes' : 'common.no')];
      }
      return typeof value === 'string' && value.trim() ? [value] : [];
    });
  }
  const rules = lines(listing.houseRules);
  const safety = lines(listing.safetyDisclosures);
  if (!rules.length && !safety.length) return null;
  return (
    <section className={styles.rules}>
      <h2>{t('discovery.thingsToKnow')}</h2>
      <div>
        {rules.length > 0 && (
          <div>
            <ScrollText aria-hidden />
            <h3>{t('discovery.houseRules')}</h3>
            <p>{rules.join('\n')}</p>
          </div>
        )}
        {safety.length > 0 && (
          <div>
            <ShieldCheck aria-hidden />
            <h3>{t('discovery.safetyInformation')}</h3>
            <p>{safety.join('\n')}</p>
          </div>
        )}
      </div>
    </section>
  );
}

export function ShortletDetail({
  listing,
  header,
  images,
  overviewImages = images,
  certified,
  host,
  hostRole,
  onMessage,
  onSignIn,
  amenities,
  onAmenities,
  children,
  more,
  feedback,
  selectedRoomId,
  onRoomSelect,
  ...booking
}: Props) {
  const t = useTranslations();
  const locale = useLocale() + '-NG';
  const { checkIn, checkOut, onDates } = booking.selection;
  const reviews = useStayReviews(listing.id);
  const district = [listing.area || listing.city, listing.state]
    .filter((part, index, parts) => part && parts.indexOf(part) === index)
    .join(', ');
  const type = label(listing.propertyStructure || listing.propertyType || t('navigation.shortLet'));
  const { privacyType } = listing;
  const privacy =
    privacyType === 'entire_place' ||
    privacyType === 'private_room' ||
    privacyType === 'shared_room'
      ? t(`stayDetail.${privacyType}`)
      : '';
  const hostName = host?.fullName?.trim();
  const hotelRooms = listing.hotelRooms ?? [];
  const isHotel = listing.propertyStructure === 'hotel' && hotelRooms.length > 0;
  const tourSections: GallerySection[] = isHotel
    ? [
        { id: 'overview', label: t('stayDetail.overview'), images: overviewImages },
        ...hotelRooms
          .filter((room) => room.images?.length)
          .map((room) => ({
            id: room.id,
            label: room.name || `${t('stayDetail.room')} ${room.unitNumber}`,
            images: room.images ?? [],
          })),
      ].filter((section) => section.images.length > 0)
    : [];
  const prettyDate = (date: string) =>
    new Date(date).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const details = [
    !!listing.guestsCount && t('shortlet.guestCount', { count: listing.guestsCount }),
    listing.bedrooms != null && t('stayDetail.bedrooms', { count: listing.bedrooms }),
    !!listing.bedsCount && t('stayDetail.beds', { count: listing.bedsCount }),
    listing.bathrooms != null && t('stayDetail.baths', { count: listing.bathrooms }),
  ];
  const icons = [Users, DoorOpen, BedDouble, Bath];

  return (
    <div className={styles.stay}>
      {header}
      <PropertyGallery images={images} title={listing.title} stay sections={tourSections} />
      {feedback && (
        <div className={styles.feedback} role="status">
          {feedback}
        </div>
      )}
      <div className={styles.layout}>
        <div className={styles.overview}>
          <section className={styles.summary}>
            <h2>{district ? t('stayDetail.place', { type, location: district }) : type}</h2>
            {details.some(Boolean) && (
              <ul aria-label={t('discovery.sleepingArrangements')}>
                {details.map((detail, index) => {
                  const Icon = icons[index];
                  return (
                    detail && (
                      <li key={detail}>
                        <Icon size={18} aria-hidden />
                        {detail}
                      </li>
                    )
                  );
                })}
              </ul>
            )}
            {(certified || privacy || listing.furnished || !!reviews.data?.count) && (
              <div className={styles.attributes}>
                {!!reviews.data?.count && (
                  <a href="#guest-reviews"><ReviewScore data={reviews.data} /></a>
                )}
                {certified && (
                  <a href="#stay-verification">
                    <ShieldCheck size={17} aria-hidden />
                    {t('discovery.verifiedProperty')}
                  </a>
                )}
                {privacy && <span>{privacy}</span>}
                {listing.furnished && (
                  <span>
                    <Sofa size={16} aria-hidden />
                    {t('common.furnished')}
                  </span>
                )}
              </div>
            )}
          </section>
          <section className={styles.host}>
            {host?.avatarUrl ? (
              <img alt="" src={host.avatarUrl} />
            ) : (
              <span aria-hidden>
                {hostName ? (
                  hostName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join('')
                ) : (
                  <Users />
                )}
              </span>
            )}
            <div>
              <h3>
                {hostName ? t('stayDetail.host', { name: hostName }) : t('propertyTools.yourHost')}
              </h3>
              <p>{hostRole}</p>
            </div>
            <button type="button" onClick={onMessage} aria-label={t('discovery.messageHost')}>
              <MessageSquare size={18} aria-hidden />
              <span>{t('discovery.messageHost')}</span>
            </button>
          </section>
          {children}
          {isHotel && (
            <section className={styles.rooms} aria-labelledby="hotel-rooms-heading">
              <div className={styles.roomsHeading}>
                <div>
                  <p className={styles.eyebrow}>{t('stayDetail.hotelStay')}</p>
                  <h2 id="hotel-rooms-heading">{t('stayDetail.chooseYourRoom')}</h2>
                </div>
                <span>{t('stayDetail.roomsAvailable', { count: hotelRooms.length })}</span>
              </div>
              <div className={styles.roomList}>
                {hotelRooms.map((room) => {
                  const active = room.id === selectedRoomId;
                  const roomName = room.name || `${t('stayDetail.room')} ${room.unitNumber}`;
                  const roomType = label(room.type || room.unitCategory || t('stayDetail.room'));
                  const roomDetails = [
                    room.bedrooms != null && t('stayDetail.bedrooms', { count: room.bedrooms }),
                    room.bathrooms != null && t('stayDetail.baths', { count: room.bathrooms }),
                    room.guestsCount != null && t('shortlet.guestCount', { count: room.guestsCount }),
                  ].filter(Boolean).join(' · ');
                  return (
                    <button
                      type="button"
                      key={room.id}
                      className={`${styles.roomCard} ${active ? styles.roomCardActive : ''}`}
                      aria-pressed={active}
                      onClick={() => onRoomSelect?.(room)}
                    >
                      <span className={styles.roomImage}>
                        {room.images?.[0] ? <img src={room.images[0]} alt="" /> : <BedDouble aria-hidden />}
                      </span>
                      <span className={styles.roomCopy}>
                        <strong>{roomName}</strong>
                        <small>{roomType}{roomDetails ? ` · ${roomDetails}` : ''}</small>
                        {room.price != null && <b>{new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(room.price)} {t('stayDetail.night')}</b>}
                      </span>
                      <span className={styles.roomAction}>{active ? t('stayDetail.selected') : t('stayDetail.chooseRoom')}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {amenities.length > 0 && (
            <section className={styles.amenities}>
              <h2>{t('stayDetail.offers')}</h2>
              <ul>
                {amenities.slice(0, 6).map((amenity) => {
                  const Icon = amenityIcons.find(([test]) => test.test(amenity))?.[1] || Check;
                  return (
                    <li key={amenity}>
                      <Icon size={23} aria-hidden />
                      {label(amenity)}
                    </li>
                  );
                })}
              </ul>
              {amenities.length > 6 && (
                <button type="button" onClick={onAmenities}>
                  {t('discovery.showAllAmenities')} ({amenities.length})
                </button>
              )}
            </section>
          )}
          <section id="stay-calendar" className={styles.calendar} tabIndex={-1}>
            <h2>{t('navigation.availability')}</h2>
            <p>
              {checkIn
                ? prettyDate(checkIn) +
                  ' – ' +
                  (checkOut ? prettyDate(checkOut) : t('common.checkOut'))
                : t('propertyTools.chooseDatesToSeeTheStayTotalUnavailableDates')}
            </p>
            <AvailabilityCalendar
              listingId={listing.id}
              selectedIn={checkIn}
              selectedOut={checkOut}
              minimumStay={listing.minimumStay}
              onSelect={(day) =>
                checkIn && !checkOut && day > checkIn ? onDates(checkIn, day) : onDates(day, '')
              }
              onClear={() => onDates('', '')}
            />
          </section>
        </div>
        <ShortletBooking {...booking} />
      </div>
      <GuestReviews state={reviews} onSignIn={onSignIn} />
      <StayRules listing={listing} />
      {more}
    </div>
  );
}
