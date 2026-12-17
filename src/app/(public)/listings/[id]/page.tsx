'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useUser } from '@clerk/nextjs';
import {
  Bath,
  BedDouble,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Scale,
  Share2,
  Square,
  Users,
  X,
} from 'lucide-react';
import { useToggleSaveListing } from '@/hooks/useListings';
import { PropertyGallery } from '@/components/properties/PropertyGallery';
import { AvailabilityCalendar } from '@/components/properties/AvailabilityCalendar';
import { getPublicListingActions, type PublicListingAction } from '@/lib/listing-actions';
import { useCompareListings } from '@/hooks/useCompareListings';

type Listing = Record<string, any>;
type StayQuote = { nights: number; totalPrice: number; basePrice: number };
const money = (value: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(value);
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const todayKey = dateKey(new Date());
const sentence = (value: unknown) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
const imageUrl = (image: any) => (typeof image === 'string' ? image : image?.url);

function Section({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`border-t border-border/80 py-8 ${className}`}>
      {children}
    </section>
  );
}
function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BedDouble;
  label: string;
  value: string | number;
}) {
  if (value === '' || value === null || value === undefined) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/45 p-3.5">
      <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export default function ListingDetailPage() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();
  const regionTag = useLocale() + '-NG';

  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const { isSignedIn, user } = useUser();
  const [listing, setListing] = useState<Listing | null>(null);
  const [similar, setSimilar] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shared, setShared] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [showAmenities, setShowAmenities] = useState(false);
  const [workflow, setWorkflow] = useState<PublicListingAction | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [adults, setAdults] = useState('1');
  const [children, setChildren] = useState('0');
  const [guestName, setGuestName] = useState('');
  const [guestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [occupants, setOccupants] = useState('1');
  const [message, setMessage] = useState('');
  const [inspectionDate, setInspectionDate] = useState('');
  const [inspectionTime, setInspectionTime] = useState('morning');
  const [inspectionType, setInspectionType] = useState('in_person');
  const [profileIncomplete, setProfileIncomplete] = useState(false);
  const [profileRequirementMessage, setProfileRequirementMessage] = useState('');
  const [quote, setQuote] = useState<StayQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const { save, unsave, isSaving, isUnsaving } = useToggleSaveListing();
  const compare = useCompareListings();
  const [compareNotice, setCompareNotice] = useState('');
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetch(`/api/listings/${encodeURIComponent(id)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((payload) => {
        const data = payload?.data || payload?.listing || payload;
        if (cancelled) return;
        setListing(data);
        setSaved(Boolean(data?.savedByCurrentUser));
        const q = new URLSearchParams({
          limit: '4',
          page: '1',
          listingType: data?.listingType || 'rent',
        });
        if (data?.area) q.set('area', data.area);
        fetch(`/api/listings?${q}`)
          .then((r) => r.json())
          .then((result) => {
            if (!cancelled)
              setSimilar(
                (result?.listings || []).filter((x: Listing) => x.id !== data.id).slice(0, 4),
              );
          })
          .catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);
  const images = useMemo(
    () => (listing?.images || []).map(imageUrl).filter(Boolean) as string[],
    [listing],
  );
  const type = listing?.listingType || 'rent';
  const isShortlet = type === 'short_let';
  const actions = getPublicListingActions(type);
  const broker = listing?.agent || listing?.owner;
  const brokerName = broker?.fullName || copyText('listingActions.listingRepresentative');
  const amenities = Array.isArray(listing?.amenities) ? listing.amenities : [];
  const primaryPrice = Number(listing?.price) || 0;
  const pricePeriod = listing?.pricePeriod || (type === 'sale' ? 'total' : 'year');
  const priceSuffix =
    type === 'sale' || pricePeriod === 'total'
      ? ''
      : ` / ${pricePeriod}`;
  const nights =
    checkIn && checkOut
      ? Math.max(
          0,
          Math.ceil(
            (new Date(`${checkOut}T00:00:00`).getTime() -
              new Date(`${checkIn}T00:00:00`).getTime()) /
              86400000,
          ),
        )
      : 0;
  const total = nights * primaryPrice;
  useEffect(() => {
    if (!listing || !isShortlet || !checkIn || !checkOut) { setQuote(null); setQuoteError(''); return; }
    const controller = new AbortController();
    setQuoteLoading(true); setQuote(null); setQuoteError('');
    const params = new URLSearchParams({ checkIn, checkOut, guests: String(Number(adults) + Number(children)) });
    fetch(`/api/listings/${listing.id}/availability?${params}`, { signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error || copyText('discovery.datesUnavailable')); return result as StayQuote; })
      .then(setQuote)
      .catch((cause) => { if (cause.name !== 'AbortError') setQuoteError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setQuoteLoading(false); });
    return () => controller.abort();
  }, [listing, isShortlet, checkIn, checkOut, adults, children]);
  const selectDate = (value: string) => {
    if (!checkIn || (checkIn && checkOut)) {
      setCheckIn(value);
      setCheckOut('');
    } else if (value > checkIn) setCheckOut(value);
    else {
      setCheckIn(value);
      setCheckOut('');
    }
  };
  const startAuth = (action?: PublicListingAction) =>
    router.push(`/sign-in?redirect_url=${encodeURIComponent(action ? `${pathname}?intent=${action}` : pathname)}`);
  const openWorkflow = async (action: PublicListingAction) => {
    setFeedback('');
    if (!isSignedIn) return startAuth(action);
    if (action === 'shortlet-booking' && !quote) { setFeedback(copyText('listingActions.chooseAvailableDatesAndGuestsFirst')); return; }
    if (action === 'rental-application') {
      const response = await fetch('/api/users/me/tenant-profile');
      const result = await response.json();
      if (!response.ok || (result?.data?.profile?.role && result.data.profile.role !== 'tenant')) {
        setFeedback(copyText('listingActions.onlyTenantAccountsCanApplyForRentalProperties'));
        return;
      }
      if (!result?.data?.profile?.phoneVerified) {
        setProfileRequirementMessage('Verify your mobile number before submitting an application.');
        setProfileIncomplete(true);
      } else {
        setProfileIncomplete(false);
      }
    }
    setWorkflow(action);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!listing || submitting) return;
    setSubmitting(true);
    setFeedback('');
    let bookingId: string | null = null;
    const email = guestEmail || user?.primaryEmailAddress?.emailAddress || '';
    try {
      let response: Response;
      if (!isShortlet && workflow === 'rental-application')
        response = await fetch('/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            listingId: listing.id,
            moveInDate: moveInDate || undefined,
            occupants: Number(occupants),
            message,
          }),
        });
      else if (!isShortlet && workflow === 'inspection')
        response = await fetch('/api/inspection-bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            listingId: listing.id,
            date: inspectionDate,
            timeSlot: inspectionTime,
            inspectionType,
          }),
        });
      else if (!isShortlet) {
        const meResponse = await fetch('/api/auth/me');
        const me = await meResponse.json();
        if (!meResponse.ok || !me.user?.id || !broker?.id)
          throw new Error(copyText('propertyTools.yourSessionCouldNotBeConfirmedPleaseSignIn'));
        const conversation = await fetch('/api/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            participants: [
              { userId: broker.id, role: listing.agent ? 'agent' : 'landlord' },
              { userId: me.user.id, role: 'tenant' },
            ],
            listingId: listing.id,
            subject: `${workflow === 'purchase-enquiry' ? 'Offer enquiry' : 'Property enquiry'} — ${listing.title}`,
          }),
        });
        const created = await conversation.json();
        if (!conversation.ok) throw new Error(created.error || copyText('propertyTools.couldNotStartConversation'));
        response = await fetch(`/api/conversations/${created.data.id}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content:
              workflow === 'purchase-enquiry'
                ? `I would like to make an offer enquiry for ${listing.title}. ${message}`
                : `I am interested in ${listing.title}. ${message}`,
          }),
        });
      } else {
        response = await fetch('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            listingId: listing.id,
            checkIn,
            checkOut,
            adults: Number(adults),
            children: Number(children),
            guestName,
            guestPhone,
            guestEmail: email,
            specialRequests,
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || copyText('discovery.couldNotPrepareThisBooking'));
        bookingId = result.booking?.id || null;
        if (!bookingId) throw new Error(copyText('discovery.couldNotPrepareThisBooking'));
        const paymentResponse = await fetch('/api/payments/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            listingId: listing.id,
            type: 'short_let',
            amount: Number(result.booking.totalPrice),
            email,
            metadata: { bookingId, description: `Shortlet booking for ${listing.title}` },
            collectionType: 'direct',
          }),
        });
        const payment = await paymentResponse.json();
        if (!paymentResponse.ok || !payment.authorizationUrl)
          throw new Error(payment.message || payment.error || copyText('propertyTools.couldNotStartPayment'));
        window.location.assign(payment.authorizationUrl);
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || copyText('discovery.couldNotCompleteThisRequest'));
      setFeedback(
        workflow === 'inspection'
          ? copyText('listingActions.inspectionRequestSubmittedTheRepresentativeWillConfirmTheSlot')
          : workflow === 'chat' || workflow === 'purchase-enquiry'
            ? copyText('listingActions.conversationStartedInYourInbox')
            : copyText('listingActions.applicationSubmittedForReview'),
      );
      setWorkflow(null);
    } catch (err) {
      if (bookingId)
        await fetch(`/api/bookings/${bookingId}`, { method: 'DELETE' }).catch(() => undefined);
      setFeedback(err instanceof Error ? err.message : copyText('listingActions.couldNotCompleteThisRequest'));
    } finally {
      setSubmitting(false);
    }
  };
  const report = async (event: FormEvent) => {
    event.preventDefault();
    if (!listing || !reportReason.trim()) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/listings/${listing.id}/flag`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: reportReason.trim() }) });
      if (!response.ok) throw new Error();
      setReportOpen(false); setReportReason(''); setFeedback(copyText('listingActions.reportReceivedOurTeamWillReviewIt'));
    } catch { setFeedback(copyText('listingActions.couldNotSendTheReportPleaseTryAgain')); }
    finally { setSubmitting(false); }
  };
  if (loading)
    return (
      <div className="min-h-screen bg-background px-4 pt-28">
        <div className="mx-auto max-w-7xl animate-pulse space-y-6">
          <div className="h-8 w-40 rounded bg-muted" />
          <div className="h-[420px] rounded-2xl bg-muted" />
        </div>
      </div>
    );
  if (error || !listing)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <p className="text-lg font-semibold">{copyText('discovery.thisListingIsNoLongerAvailable')}</p>
        <Link href="/listings" className="text-sm font-medium text-primary">
          {copyText('discovery.backToListings')}
        </Link>
      </div>
    );
  const shownDescription = showMore
    ? listing.description
    : String(listing.description || '').slice(0, 420);
  const charges = [[copyText('common.cautionDeposit'), listing.cautionDeposit], [copyText('common.serviceCharge'), listing.serviceCharge], [copyText('workflow.agency'), listing.agencyFee], [copyText('propertyTools.legalAgreementFee'), listing.agreementFee], [copyText('common.stampDuty'), listing.stampDuty]].filter(([, value]) => value !== null && value !== undefined && Number(value) > 0) as [string, number][];
  const listedCost = primaryPrice + charges.reduce((sum, [, value]) => sum + Number(value), 0);
  const coordinates = listing.coordinates && typeof listing.coordinates === 'object' ? listing.coordinates : null;
  const lat = Number(coordinates?.lat ?? coordinates?.latitude);
  const lng = Number(coordinates?.lng ?? coordinates?.longitude);
  const hasMap = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
  return (
    <div className="listing-detail-page min-h-screen bg-[var(--market-canvas)] pb-12 pt-6 text-foreground">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-3">

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (!isSignedIn) {
                  startAuth();
                  return;
                }
                if (!id || isSaving || isUnsaving) return;
                if (saved) unsave(id, { onSuccess: () => setSaved(false) });
                else save(id, { onSuccess: () => setSaved(true) });
              }}
              aria-label={saved ? copyText('discovery.removeSavedListing') : copyText('discovery.saveListing')}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted ${saved ? 'text-red-500' : 'text-muted-foreground'}`}
            >
              <Heart className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
              <span className="hidden sm:inline">{saved ? copyText('common.saved') : copyText('common.save')}</span>
            </button>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${window.location.origin}/listings/${id}`);
                } catch {
                  setFeedback(copyText('listingActions.couldNotCopyTheListingLinkPleaseCopyThe'));
                  return;
                }
                setShared(true);
                setTimeout(() => setShared(false), 1800);
              }}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
              aria-label={copyText('discovery.shareListing')}
            >
              <Share2 className="h-4 w-4" />
              <span className="hidden sm:inline">{copyText('common.share')}</span>
            </button>
            {shared && <span className="text-xs text-muted-foreground">{copyText('discovery.linkCopied')}</span>}
            <button type="button" onClick={() => isSignedIn ? setReportOpen(true) : startAuth()} aria-label={copyText('propertyTools.reportListing')} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted"><Flag className="h-4 w-4" /><span className="hidden sm:inline">{copyText('propertyTools.report')}</span></button>
          </div>
        </div>
        <div className="mb-6">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-md bg-muted px-2 py-1 font-medium">{sentence(type)}</span>
            {listing.verification?.overallStatus === 'certified' && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 font-medium text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" /> {copyText('discovery.propatiboxCertified')}
              </span>
            )}
          </div>
          <h1 className="max-w-4xl text-3xl font-semibold tracking-tight sm:text-4xl">
            {listing.title}
          </h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            {[listing.address, listing.area, listing.city, listing.state].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(', ') ||
              listing.address ||
              copyText('discovery.locationNotProvided')}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={compare.ids.length >= compare.max && !compare.ids.includes(id)} aria-pressed={compare.ids.includes(id)} onClick={() => { const selected = compare.ids.includes(id); if (compare.toggle(id)) setCompareNotice(selected ? copyText('listingActions.removedFromComparison') : copyText('listingActions.addedToComparison')); else setCompareNotice(copyText('propertyTools.comparisonLimit', { max: compare.max })); }} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-semibold text-primary hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"><Scale aria-hidden="true" className="h-4 w-4" />{compare.ids.includes(id) ? copyText('discovery.removeFromComparison') : copyText('discovery.addToCompare')}</button>
            {compare.ids.length > 0 && <Link href={compare.href} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{copyText('discovery.viewComparison')}{compare.ids.length}/{compare.max})</Link>}
            {compareNotice && <span role="status" className="text-xs text-muted-foreground">{compareNotice}</span>}
          </div>
          {isShortlet && <a href="#booking" className="mt-3 inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline lg:hidden">{copyText('discovery.checkAvailabilityAndPrice')}</a>}
        </div>
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <PropertyGallery images={images} title={listing.title} />
            <div className="grid grid-cols-2 gap-2 py-6 sm:grid-cols-4">
              <>
                {isShortlet ? (
                  <Stat icon={Users} label={copyText('navigation.guests')} value={listing.guestsCount || ''} />
                ) : (
                  <Stat
                    icon={Square}
                    label={listing.propertyType === 'land' ? copyText('discovery.landSize') : copyText('discovery.floorArea')}
                    value={listing.sizeSqm ? `${Number(listing.sizeSqm).toLocaleString()} m²` : ''}
                  />
                )}
              </>
              {listing.propertyType !== 'land' && <Stat icon={BedDouble} label={isShortlet ? copyText('common.bedrooms') : copyText('common.bedrooms')} value={listing.bedrooms || ''} />}
              {isShortlet && <Stat icon={BedDouble} label={copyText('common.beds')} value={listing.bedsCount || ''} />}
              {listing.propertyType !== 'land' && <Stat icon={Bath} label={copyText('common.bathrooms')} value={listing.bathrooms || ''} />}
              {listing.propertyType !== 'land' && !isShortlet && <Stat icon={Car} label={copyText('common.parking')} value={listing.parkingSpaces || ''} />}
            </div>
            <Section>
              <h2 className="text-xl font-semibold">{copyText('discovery.aboutThisProperty')}</h2>
              {listing.description ? (
                <>
                  <p className="mt-4 max-w-3xl whitespace-pre-line text-[15px] leading-7 text-muted-foreground">
                    {shownDescription}
                    {!showMore && String(listing.description).length > 420 ? '…' : ''}
                  </p>
                  {String(listing.description).length > 420 && (
                    <button
                      type="button"
                      onClick={() => setShowMore(!showMore)}
                      className="mt-3 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {showMore ? copyText('discovery.showLess') : copyText('discovery.showMore')}
                    </button>
                  )}
                </>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  {copyText('discovery.theOwnerHasNotAddedADescriptionForThis')}
                </p>
              )}
            </Section>
            {type === 'rent' && (
              <Section>
                <h2 className="text-xl font-semibold">{copyText('propertyTools.rentalTerms')}</h2>
                <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2"><p><span className="text-muted-foreground">{copyText('navigation.rent')}</span><br /><strong>{money(primaryPrice)}{priceSuffix}</strong></p>{listing.availableFrom && <p><span className="text-muted-foreground">{copyText('discovery.availableFrom2')}</span><br /><strong>{new Date(listing.availableFrom).toLocaleDateString(regionTag)}</strong></p>}{listing.minimumStay && <p><span className="text-muted-foreground">{copyText('discovery.minimumTenancy')}</span><br /><strong>{copyText('common.monthsCount', { count: listing.minimumStay })}</strong></p>}{listing.furnished && <p><span className="text-muted-foreground">{copyText('common.furnishing')}</span><br /><strong>{copyText('common.furnished')}</strong></p>}</div>
                {charges.length > 0 && <div className="mt-6 max-w-lg border-t border-border pt-5"><h3 className="font-semibold">{copyText('discovery.listedUpfrontCosts')}</h3><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between"><dt>{copyText('navigation.rent')}</dt><dd>{money(primaryPrice)}</dd></div>{charges.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}<div className="flex justify-between border-t border-border pt-3 font-semibold"><dt>{copyText('discovery.totalOfListedCosts')}</dt><dd>{money(listedCost)}</dd></div></dl><p className="mt-3 text-xs text-muted-foreground">{copyText('propertyTools.confirmAnyOtherChargesAndPaymentTermsWithThe')}</p></div>}
              </Section>
            )}
            {listing.verification && listing.verification.overallStatus !== 'not_started' && <Section><h2 className="text-xl font-semibold">{copyText('navigation.verification')}</h2><p className="mt-3 text-sm text-muted-foreground">{listing.verification.overallStatus === 'certified' ? copyText('discovery.propatiboxCertificationCompletedTheRecordedChecksBelow') : copyText('discovery.verificationIsInProgressThisPropertyIsNotYet')}</p><dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{[[copyText('discovery.identityReview'), listing.verification.l2Status], [copyText('discovery.titleReview'), listing.verification.l1Status], [copyText('discovery.physicalInspection'), listing.verification.l4Status], [copyText('discovery.finalCertification'), listing.verification.l5Status]].map(([label, status]) => <div key={label} className="flex justify-between gap-3 border-b border-border py-2"><dt>{label}</dt><dd className="font-medium">{status === 'approved' ? copyText('common.approved') : status === 'rejected' ? copyText('discovery.notApproved') : copyText('common.pending')}</dd></div>)}</dl>{listing.verification.reviewedAt && <p className="mt-3 text-xs text-muted-foreground">{copyText('discovery.reviewed')} {new Date(listing.verification.reviewedAt).toLocaleDateString(regionTag)}</p>}</Section>}
            {Array.isArray(listing.documents) && listing.documents.length > 0 && <Section><h2 className="text-xl font-semibold">{copyText('propertyTools.propertyDocuments')}</h2><ul className="mt-4 space-y-2">{listing.documents.map((document: Listing) => <li key={document.id}><a href={document.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{document.name}</a></li>)}</ul></Section>}
            <Section><h2 className="text-xl font-semibold">{copyText('common.location')}</h2><p className="mt-3 text-sm text-muted-foreground">{[listing.address, listing.area, listing.city, listing.state].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(', ')}</p>{hasMap && <iframe title={copyText('propertyTools.mapOfValue', { value: listing.title })} loading="lazy" className="mt-4 h-64 w-full rounded-lg border border-border" src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.012}%2C${lat - 0.012}%2C${lng + 0.012}%2C${lat + 0.012}&layer=mapnik&marker=${lat}%2C${lng}`} />}</Section>
            <Section><h2 className="text-xl font-semibold">{copyText('discovery.listingInformation')}</h2><dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-muted-foreground">{copyText('discovery.listingID')}</dt><dd className="font-medium">{listing.id}</dd></div><div><dt className="text-muted-foreground">{copyText('common.listed')}</dt><dd className="font-medium">{new Date(listing.publishedAt || listing.createdAt).toLocaleDateString(regionTag)}</dd></div>{listing.updatedAt && <div><dt className="text-muted-foreground">{copyText('common.updated')}</dt><dd className="font-medium">{new Date(listing.updatedAt).toLocaleDateString(regionTag)}</dd></div>}</dl></Section>
            {amenities.length > 0 && (
              <Section>
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xl font-semibold">{copyText('discovery.whatThisPlaceOffers')}</h2>
                  <button
                    type="button"
                    onClick={() => setShowAmenities(true)}
                    className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {copyText('discovery.showAllAmenities')}
                  </button>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {amenities.slice(0, 6).map((amenity: string) => (
                    <div key={amenity} className="flex items-center gap-3 text-sm">
                      <Check className="h-4 w-4 text-primary" />
                      {sentence(amenity)}
                    </div>
                  ))}
                </div>
              </Section>
            )}
            {isShortlet && (
              <Section>
                <h2 className="text-xl font-semibold">{copyText('discovery.sleepingArrangements')}</h2><div className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted-foreground">{listing.guestsCount && <p>{copyText('discovery.upTo')} <strong className="text-foreground">{listing.guestsCount} {listing.guestsCount === 1 ? 'guest' : 'guests'}</strong></p>}{listing.bedrooms !== null && <p><strong className="text-foreground">{listing.bedrooms}</strong> {listing.bedrooms === 1 ? 'bedroom' : 'bedrooms'}</p>}{listing.bedsCount && <p><strong className="text-foreground">{listing.bedsCount}</strong> {listing.bedsCount === 1 ? 'bed' : 'beds'}</p>}</div>
              </Section>
            )}
            {isShortlet && (
              <Section>
                <h2 className="text-xl font-semibold">{copyText('navigation.availability')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {copyText('propertyTools.chooseDatesToSeeTheStayTotalUnavailableDates')}
                </p>
                <div className="mt-5 max-w-md">
                  <AvailabilityCalendar
                    listingId={listing.id}
                    selectedIn={checkIn}
                    selectedOut={checkOut}
                    minimumStay={listing.minimumStay}
                    onSelect={selectDate}
                  />
                </div>
              </Section>
            )}
            <Section>
              <h2 className="text-xl font-semibold">{copyText('propertyTools.yourHost')}</h2>
              <div className="mt-5 flex items-center gap-4">
                {broker?.avatarUrl ? <img src={broker.avatarUrl} alt={brokerName} className="h-14 w-14 rounded-xl object-cover" /> : <div className="grid h-14 w-14 place-items-center rounded-xl bg-primary/10 text-lg font-semibold text-primary">
                  {brokerName
                    .split(' ')
                    .map((x: string) => x[0])
                    .slice(0, 2)
                    .join('')}
                </div>}
                <div>
                  <p className="font-semibold">{brokerName}</p>
                  <p className="text-sm text-muted-foreground">
                    {listing.agent ? copyText('discovery.listingAgent') : copyText('common.propertyOwner')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openWorkflow('chat')}
                className="button-secondary mt-5"
              >
                <MessageSquare className="h-4 w-4" /> {copyText('discovery.messageHost')}
              </button>
            </Section>
            {isShortlet && (listing.houseRules || listing.safetyDisclosures) && (
              <Section>
                <h2 className="text-xl font-semibold">{copyText('discovery.thingsToKnow')}</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {listing.houseRules && (
                    <div>
                      <h3 className="font-medium">{copyText('discovery.houseRules')}</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                        {typeof listing.houseRules === 'string'
                          ? listing.houseRules
                          : Object.values(listing.houseRules).join('\n')}
                      </p>
                    </div>
                  )}
                  {listing.safetyDisclosures && (
                    <div>
                      <h3 className="font-medium">{copyText('discovery.safetyInformation')}</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                        {typeof listing.safetyDisclosures === 'string'
                          ? listing.safetyDisclosures
                          : Object.values(listing.safetyDisclosures).join('\n')}
                      </p>
                    </div>
                  )}
                </div>
              </Section>
            )}
            {similar.length > 0 && (
              <Section>
                <h2 className="text-xl font-semibold">
                  {copyText(isShortlet ? 'propertyTools.similarStays' : 'propertyTools.similarProperties', { area: listing.area || copyText('discovery.thisArea') })}
                </h2>
                <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                  {similar.map((item: Listing) => (
                    <Link
                      key={item.id}
                      href={`/listings/${item.id}`}
                      className="group overflow-hidden rounded-xl border border-border/80 bg-card transition-colors hover:border-primary/50"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-muted">
                        {imageUrl(item.images?.[0]) || item.coverImage ? <img src={imageUrl(item.images?.[0]) || item.coverImage} alt={item.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center text-sm text-muted-foreground">{copyText('discovery.photosPending')}</div>}
                      </div>
                      <div className="p-4">
                        <p className="line-clamp-1 text-sm font-semibold">{item.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[item.area, item.state].filter(Boolean).join(', ')}
                        </p>
                        <p className="mt-3 text-sm font-semibold">
                          {money(Number(item.price) || 0)}{' '}
                          <span className="font-normal text-muted-foreground">{item.listingType === 'short_let' ? '/ night' : item.listingType === 'rent' ? `/ ${item.pricePeriod || 'year'}` : ''}</span>
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </Section>
            )}
          </div>
          {isShortlet ? (
            <aside id="booking" className="scroll-mt-24 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
              <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <span className="text-2xl font-semibold tracking-tight">
                      {money(primaryPrice)}
                    </span>
                    <span className="text-sm text-muted-foreground"> / night</span>
                  </div>
                  {listing.furnished && (
                    <span className="text-xs text-muted-foreground">{copyText('common.furnished')}</span>
                  )}
                </div>
                <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-lg border border-border/80">
                  <label className="border-r border-border/80 p-3 text-[11px] font-semibold uppercase tracking-wide">
                    {copyText('common.checkIn')}
                    <input
                      type="date"
                      value={checkIn}
                      onChange={(e) => selectDate(e.target.value)}
                      className="mt-1 block w-full bg-transparent text-sm font-normal outline-none"
                    />
                  </label>
                  <label className="p-3 text-[11px] font-semibold uppercase tracking-wide">
                    {copyText('common.checkOut')}
                    <input
                      type="date"
                      value={checkOut}
                      min={checkIn || todayKey}
                      onChange={(e) => setCheckOut(e.target.value)}
                      className="mt-1 block w-full bg-transparent text-sm font-normal outline-none"
                    />
                  </label>
                </div>
                <div className="mt-3 rounded-lg border border-border/80 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-2">
                      <Users className="h-4 w-4 text-muted-foreground" /> {copyText('navigation.guests')}
                    </span>
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAdults(String(Math.max(1, Number(adults) - 1)))}
                        className="grid h-7 w-7 place-items-center rounded-full border border-border"
                      >
                        −
                      </button>
                      {Number(adults) + Number(children)}
                      <button
                        type="button"
                        onClick={() =>
                          setAdults(
                            String(Math.min(Number(listing.guestsCount) || 20, Number(adults) + 1)),
                          )
                        }
                        className="grid h-7 w-7 place-items-center rounded-full border border-border"
                      >
                        +
                      </button>
                    </span>
                  </div>
                </div>
                {nights > 0 && (
                  <div className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
                    <div className="flex justify-between"><span>{copyText('common.nightsCount', { count: nights })}</span><span>{quote ? money(quote.totalPrice) : copyText('discovery.checking')}</span></div>
                    <div className="flex justify-between font-semibold">
                      <span>{copyText('discovery.estimatedTotal')}</span>
                      <span>{quote ? money(quote.totalPrice) : '—'}</span>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => openWorkflow(actions.primary.action)}
                  disabled={!quote || quoteLoading}
                  className="button-primary mt-5 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CalendarDays className="h-4 w-4" />{' '}
                  {quote ? copyText('discovery.continueToBooking') : copyText('discovery.checkAvailability')}
                </button>
                {quoteError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{quoteError}</p>}
                {listing.minimumStay && (
                  <p className="mt-3 text-center text-xs text-muted-foreground">
                    {copyText('discovery.minimumStay')} {copyText('common.nightsCount', { count: listing.minimumStay })}
                  </p>
                )}
                {feedback && (
                  <p
                    role="status"
                    className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-primary"
                  >
                    {feedback}
                  </p>
                )}
                <p className="mt-4 text-center text-xs text-muted-foreground">
                  {copyText('propertyTools.yourRequestIsValidatedAgainstCurrentAvailabilityBeforeIt')}
                </p>
              </div>
            </aside>
          ) : (
            <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
              <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
                <p className="text-xs font-medium text-muted-foreground">
                  {type === 'sale'
                    ? copyText('public.forSale')
                    : type === 'share'
                      ? copyText('discovery.roomShare')
                      : type === 'commercial'
                        ? copyText('discovery.commercialProperty')
                        : copyText('public.forRent')}
                </p>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-semibold tracking-tight">
                    {money(primaryPrice)}
                  </span>
                  <span className="text-sm text-muted-foreground">{priceSuffix}</span>
                </div>
                {listing.furnished && (
                  <p className="mt-2 text-sm text-muted-foreground">{copyText('common.furnished')}</p>
                )}
                {type === 'rent' && charges.length > 0 && <p className="mt-3 text-xs leading-5 text-muted-foreground">{copyText('propertyTools.additionalCharges', { count: charges.length })}</p>}
                <div className="my-5 h-px bg-border" />
                <button
                  type="button"
                  onClick={() => openWorkflow(actions.primary.action)}
                  className="button-primary w-full justify-center"
                >
                  <MessageSquare className="h-4 w-4" /> {localLabel(actions.primary.label)}
                </button>
                <div className="mt-3 grid gap-2">
                  {actions.secondary.map((item) => (
                    <button
                      key={item.action}
                      type="button"
                      onClick={() => openWorkflow(item.action)}
                      className="button-secondary w-full justify-center"
                    >
                      {localLabel(item.label)}
                    </button>
                  ))}
                </div>
                {feedback && (
                  <p
                    role="status"
                    className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-primary"
                  >
                    {feedback}
                  </p>
                )}
                <p className="mt-4 text-center text-xs text-muted-foreground">
                  {copyText('discovery.yourNextStepStaysTiedToThisListingAnd')}
                </p>
              </div>
            </aside>
          )}
        </div>
      </div>
      {showAmenities && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copyText('common.amenities')}
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">{copyText('common.amenities')}</h2>
              <button
                onClick={() => setShowAmenities(false)}
                aria-label={copyText('discovery.closeAmenities')}
                className="icon-button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {amenities.map((amenity: string) => (
                <div key={amenity} className="flex items-center gap-3 text-sm">
                  <Check className="h-4 w-4 text-primary" />
                  {sentence(amenity)}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {reportOpen && <div role="dialog" aria-modal="true" aria-label={copyText('propertyTools.reportListing')} className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4"><form onSubmit={report} className="w-full max-w-md rounded-xl bg-card p-6 text-foreground"><div className="flex items-start justify-between"><h2 className="text-xl font-semibold">{copyText('discovery.reportThisListing')}</h2><button type="button" onClick={() => setReportOpen(false)} aria-label={copyText('propertyTools.closeReport')}><X className="h-5 w-5" /></button></div><p className="mt-2 text-sm text-muted-foreground">{copyText('discovery.tellUsWhatAppearsIncorrectOrUnsafeOurTeam')}</p><label className="mt-5 block text-sm font-semibold">{copyText('discovery.reason')}<textarea required minLength={5} maxLength={500} value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="mt-2 min-h-28 w-full rounded-md border border-border p-3 font-normal" /></label><button type="submit" disabled={submitting} className="mt-4 min-h-11 w-full rounded-md bg-[#064e3b] px-4 font-semibold text-white disabled:opacity-50">{submitting ? copyText('common.sending') : copyText('propertyTools.sendReport')}</button></form></div>}
      {workflow === 'shortlet-booking' && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  {copyText('propertyTools.reservationRequest')}
                </p>
                <h2 className="mt-1 text-xl font-semibold">{copyText('propertyTools.finishYourStayDetails')}</h2>
              </div>
              <button
                onClick={() => setWorkflow(null)}
                aria-label={copyText('propertyTools.closeReservation')}
                className="icon-button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 rounded-xl bg-muted/45 p-4 text-sm">
              <div className="flex justify-between">
                <span>{listing.title}</span>
                <span>{copyText('common.nightsCount', { count: nights })}</span>
              </div>
              <p className="mt-1 font-semibold">{money(quote?.totalPrice || 0)}</p>
            </div>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <label className="field-label">
                {copyText('propertyTools.guestName')}
                <input
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="field-input"
                />
              </label>
              <label className="field-label">
                {copyText('common.phoneNumber')}
                <input
                  required
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  className="field-input"
                />
              </label>
              <label className="field-label">
                {copyText('operations.children')}
                <input
                  min="0"
                  max={Number(listing.guestsCount) || 20}
                  type="number"
                  value={children}
                  onChange={(e) => setChildren(e.target.value)}
                  className="field-input"
                />
              </label>
              <label className="field-label">
                {copyText('operations.specialRequests')}
                <textarea
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  className="field-input min-h-20"
                />
              </label>
              <p className="text-xs leading-5 text-muted-foreground">
                {copyText('propertyTools.thisCreatesAPendingBookingRequestPaymentAndConfirmation')}
              </p>
              <button
                disabled={submitting}
                className="button-primary w-full justify-center"
                type="submit"
              >
                {submitting ? copyText('common.submitting') : copyText('propertyTools.submitReservationRequest')}
              </button>
            </form>
          </div>
        </div>
      )}
      {workflow && !isShortlet && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  {type === 'sale'
                    ? copyText('discovery.purchaseEnquiry')
                    : type === 'rent'
                      ? copyText('discovery.rentalApplication')
                      : copyText('discovery.propertyEnquiry')}
                </p>
                <h2 className="mt-1 text-xl font-semibold">{listing.title}</h2>
              </div>
              <button
                onClick={() => setWorkflow(null)}
                aria-label={copyText('propertyTools.closeWorkflow')}
                className="icon-button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {profileIncomplete ? (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-muted-foreground">
                  {profileRequirementMessage || 'Verify your mobile number before submitting an application.'}
                </p>
                <Link
                  href="/dashboard/tenant/profile"
                  className="button-primary w-full justify-center"
                >
                  {copyText('propertyTools.completeTenantProfile')}
                </Link>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-6 space-y-4">
                {workflow === 'rental-application' && (
                  <>
                    <label className="field-label">
                      {copyText('propertyTools.intendedMoveInDate')}
                      <input
                        required
                        type="date"
                        value={moveInDate}
                        onChange={(e) => setMoveInDate(e.target.value)}
                        className="field-input"
                      />
                    </label>
                    <label className="field-label">
                      {copyText('propertyTools.numberOfOccupants')}
                      <input
                        required
                        min="1"
                        type="number"
                        value={occupants}
                        onChange={(e) => setOccupants(e.target.value)}
                        className="field-input"
                      />
                    </label>
                  </>
                )}
                {workflow === 'inspection' && (
                  <>
                    <label className="field-label">
                      {copyText('propertyTools.preferredDate')}
                      <input
                        required
                        type="date"
                        value={inspectionDate}
                        onChange={(e) => setInspectionDate(e.target.value)}
                        className="field-input"
                      />
                    </label>
                    <label className="field-label">
                      {copyText('propertyTools.timeSlot')}
                      <select
                        value={inspectionTime}
                        onChange={(e) => setInspectionTime(e.target.value)}
                        className="field-input"
                      >
                        <option value="morning">{copyText('updates.morning')}</option>
                        <option value="afternoon">{copyText('updates.afternoon')}</option>
                        <option value="evening">{copyText('updates.evening')}</option>
                      </select>
                    </label>
                    <label className="field-label">
                      {copyText('workspace.inspectionType')}
                      <select
                        value={inspectionType}
                        onChange={(e) => setInspectionType(e.target.value)}
                        className="field-input"
                      >
                        <option value="in_person">{copyText('discovery.inPerson')}</option>
                        <option value="virtual">{copyText('operations.virtual')}</option>
                      </select>
                    </label>
                  </>
                )}
                {(workflow === 'chat' ||
                  workflow === 'purchase-enquiry' ||
                  workflow === 'rental-application') && (
                  <label className="field-label">
                    {copyText('dashboard.message')}
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="field-input min-h-24"
                      placeholder={copyText('propertyTools.addANoteForTheRepresentativeOptional')}
                    />
                  </label>
                )}
                <button
                  disabled={submitting}
                  className="button-primary w-full justify-center"
                  type="submit"
                >
                  {submitting
                    ? copyText('common.submitting')
                    : workflow === 'inspection'
                      ? copyText('propertyTools.requestInspection')
                      : workflow === 'chat'
                        ? copyText('propertyTools.startConversation')
                        : workflow === 'purchase-enquiry'
                          ? copyText('discovery.sendOfferEnquiry')
                          : copyText('propertyTools.submitApplication')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
