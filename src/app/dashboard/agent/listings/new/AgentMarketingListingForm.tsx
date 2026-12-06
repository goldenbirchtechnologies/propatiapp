'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  ImageIcon,
  Loader2,
  MapPin,
  Megaphone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type Unit = {
  id: string;
  label: string;
  rent: number;
  occupancy: string;
  status: string;
};

export type EligibleProperty = {
  id: string;
  sourceListingId: string | null;
  propertyId: string | null;
  title: string;
  address: string;
  area: string;
  state: string;
  propertyType: string;
  listingType: string;
  price: number;
  pricePeriod: string | null;
  coverImage: string | null;
  ownerName: string;
  assignmentStatus: string;
  permissionStatus: string;
  sourceStatus: string;
  scopedUnitCount: number;
  vacantUnitCount: number;
  creatableUnitIds: string[];
  activeListingIds: string[];
  existingListing: {
    id: string;
    status: string;
    approvalStatus: string;
    isActive: boolean;
  } | null;
  units: Unit[];
  canCreateListing: boolean;
};

type CreatedListing = {
  id: string;
  title: string;
  status: string;
};

function humanise(value: string) {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function money(value: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(value);
}

function StatusChip({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'info';
}) {
  const toneClass = {
    neutral:
      'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300',
    success:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200',
    warning:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200',
    info:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-200',
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold leading-none ${toneClass}`}
    >
      {children}
    </span>
  );
}

function PropertyCard({
  property,
  onCreate,
}: {
  property: EligibleProperty;
  onCreate: () => void;
}) {
  const existingLabel = property.existingListing
    ? humanise(property.existingListing.status)
    : null;
  const unitSummary =
    property.scopedUnitCount === 0
      ? 'Whole assigned property'
      : `${property.vacantUnitCount} vacant of ${property.scopedUnitCount} assigned ${
          property.scopedUnitCount === 1 ? 'unit' : 'units'
        }`;

  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-emerald-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-500/40">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800 sm:h-24 sm:w-36">
          {property.coverImage ? (
            <img
              src={property.coverImage}
              alt={`${property.title} property`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-zinc-400 dark:text-zinc-500">
              <ImageIcon className="h-6 w-6" aria-hidden="true" />
              <span className="sr-only">No property image available</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                {property.title}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                <span>{property.propertyType}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {[property.address, property.area, property.state]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </div>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <UserRound className="h-3.5 w-3.5" />
                Assigned landlord: {property.ownerName}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                {money(property.price)}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {property.pricePeriod ? humanise(property.pricePeriod) : property.listingType}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <StatusChip tone="success">
              <Check className="h-3 w-3" />
              Assignment active
            </StatusChip>
            <StatusChip tone="success">
              <ShieldCheck className="h-3 w-3" />
              Permission granted
            </StatusChip>
            {property.existingListing ? (
              <StatusChip tone={property.existingListing.isActive ? 'warning' : 'neutral'}>
                <Megaphone className="h-3 w-3" />
                {existingLabel}
              </StatusChip>
            ) : (
              <StatusChip>
                <Circle className="h-3 w-3" />
                No marketplace listing
              </StatusChip>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{unitSummary}</p>
            {property.canCreateListing ? (
              <button
                type="button"
                onClick={onCreate}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
              >
                Create listing
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : property.existingListing?.isActive ? (
              <Link
                href="/dashboard/agent/listings"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                View listing
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500"
              >
                No vacant units
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function PermissionExplainer() {
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
        <p className="font-semibold text-zinc-900 dark:text-white">
          How listing permissions work
        </p>
      </div>
      <ul className="mt-3 space-y-2.5 text-xs leading-5 text-zinc-700 dark:text-zinc-300">
        <li className="flex gap-2">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          The landlord assigns a property and explicitly grants listing-creation
          permission.
        </li>
        <li className="flex gap-2">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          Publication also requires the property or an assigned unit to be available.
        </li>
        <li className="flex gap-2">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          Active marketplace adverts cannot be duplicated for the same property or unit.
        </li>
      </ul>
      <p className="mt-3 border-t border-zinc-200 pt-3 text-xs leading-5 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
        Agents cannot grant themselves permissions. Only the landlord can change the
        mandate.
      </p>
    </div>
  );
}

export default function AgentMarketingListingForm({
  properties,
  initialSourceListingId,
  emptyContext,
}: {
  properties: EligibleProperty[];
  initialSourceListingId?: string;
  emptyContext: string | null;
}) {
  const router = useRouter();
  const initialProperty = properties.find(
    (property) =>
      property.id === initialSourceListingId && property.canCreateListing,
  );
  const [propertyId, setPropertyId] = useState(initialProperty?.id ?? '');
  const [permissionExplained, setPermissionExplained] = useState(false);
  const [title, setTitle] = useState(initialProperty?.title ?? '');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(String(initialProperty?.price || ''));
  const [pricePeriod, setPricePeriod] = useState(
    initialProperty?.pricePeriod || 'year',
  );
  const [unitIds, setUnitIds] = useState<string[]>(
    initialProperty?.creatableUnitIds ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdListing, setCreatedListing] = useState<CreatedListing | null>(null);

  const property = useMemo(
    () => properties.find((item) => item.id === propertyId) ?? null,
    [properties, propertyId],
  );
  const availableUnits =
    property?.units.filter((unit) => property.creatableUnitIds.includes(unit.id)) ?? [];

  const choiceHref = (id?: string) =>
    id
      ? `/dashboard/agent/listings/new?sourceListingId=${encodeURIComponent(id)}`
      : '/dashboard/agent/listings/new';

  const chooseProperty = (nextProperty: EligibleProperty) => {
    setPropertyId(nextProperty.id);
    setTitle(nextProperty.title);
    setDescription('');
    setPrice(String(nextProperty.price || ''));
    setPricePeriod(nextProperty.pricePeriod || 'year');
    setUnitIds(nextProperty.creatableUnitIds);
    setSubmitError(null);
    setCreatedListing(null);
    router.replace(choiceHref(nextProperty.id), { scroll: false });
  };

  const returnToProperties = () => {
    setPropertyId('');
    setTitle('');
    setDescription('');
    setPrice('');
    setPricePeriod('year');
    setUnitIds([]);
    setSubmitError(null);
    setCreatedListing(null);
    router.replace(choiceHref(), { scroll: false });
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!property) return;

    setSaving(true);
    setSubmitError(null);
    try {
      const response = await fetch('/api/dashboard/agent/marketing-listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceListingId: property.sourceListingId,
          propertyId: property.propertyId,
          title,
          description,
          unitIds,
          price: price ? Number(price) : undefined,
          pricePeriod: pricePeriod || undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Unable to create listing');
      }

      const listing = result.data as CreatedListing;
      setCreatedListing(listing);
      toast({
        title:
          listing.status === 'published'
            ? 'Listing published'
            : 'Listing saved for approval',
        description: 'The marketing record is linked to the landlord-owned property.',
      });
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to create listing.';
      setSubmitError(message);
      toast({
        title: 'Could not create listing',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (createdListing) {
    const published = createdListing.status === 'published';
    return (
      <div
        className="rounded-xl border border-emerald-200 bg-white p-6 dark:border-emerald-500/25 dark:bg-zinc-900"
        role="status"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-zinc-950 dark:text-white">
          {published ? 'Listing published' : 'Listing saved for landlord approval'}
        </h2>
        <p className="mt-1.5 max-w-[65ch] text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          {published
            ? 'The marketplace advert is now active and linked to the landlord-owned property.'
            : 'The advert was created as a draft because publication permission was not delegated. The landlord can review it before publication.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/dashboard/agent/listings"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
          >
            View my listings
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={returnToProperties}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Choose another property
          </button>
        </div>
      </div>
    );
  }

  if (properties.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
              No eligible properties yet.
            </h2>
            <p className="mt-2 max-w-[65ch] text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              A landlord needs to assign a property to you and enable
              listing-creation permission before you can publish it to the
              marketplace.
            </p>
            {emptyContext && (
              <p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-200">
                {emptyContext}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/dashboard/agent/properties"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
          >
            View landlord assignments
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            aria-expanded={permissionExplained}
            aria-controls="permission-explanation"
            onClick={() => setPermissionExplained((current) => !current)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            How listing permissions work
            <ChevronDown
              className={cn(
                'h-4 w-4 transition-transform',
                permissionExplained && 'rotate-180',
              )}
            />
          </button>
        </div>

        {permissionExplained && (
          <div id="permission-explanation" className="mt-4">
            <PermissionExplainer />
          </div>
        )}
      </div>
    );
  }

  if (!property) {
    return (
      <div className="space-y-3">
        {properties.map((item) => (
          <PropertyCard
            key={item.id}
            property={item}
            onCreate={() => chooseProperty(item)}
          />
        ))}
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={returnToProperties}
        className="inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-zinc-600 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-zinc-400 dark:hover:text-emerald-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to eligible properties
      </button>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusChip tone="success">
          <Check className="h-3 w-3" />
          Assignment active
        </StatusChip>
        <StatusChip tone="success">
          <ShieldCheck className="h-3 w-3" />
          Permission granted
        </StatusChip>
        {property.existingListing && (
          <StatusChip tone={property.existingListing.isActive ? 'warning' : 'neutral'}>
            <Megaphone className="h-3 w-3" />
            Existing: {humanise(property.existingListing.status)}
          </StatusChip>
        )}
      </div>

      <form
        onSubmit={submit}
        className="mt-3 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_290px]"
      >
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <Megaphone className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                Marketing details
              </h2>
              <p className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">
                Write the public-facing copy. Ownership and pricing remain controlled
                by the landlord.
              </p>
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="mt-4 flex gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">The listing could not be created.</p>
                <p className="mt-0.5 text-xs leading-5">{submitError}</p>
              </div>
            </div>
          )}

          <label className="mt-5 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Listing title
            <input
              required
              minLength={5}
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
            />
          </label>

          <label className="mt-4 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={5000}
              rows={7}
              placeholder="Describe the property accurately for prospective tenants or buyers."
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-400"
            />
          </label>

          {!property.sourceListingId && (
            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Advertised price (NGN)
                <input
                  required
                  min="1"
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                />
              </label>
              <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Billing period
                <select
                  value={pricePeriod}
                  onChange={(event) => setPricePeriod(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                >
                  <option value="month">Per month</option>
                  <option value="year">Per year</option>
                  <option value="night">Per night</option>
                  <option value="total">Total price</option>
                </select>
              </label>
            </div>
          )}

          {availableUnits.length > 0 && (
            <fieldset className="mt-4">
              <legend className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Units to advertise
              </legend>
              <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                Only vacant, available units not covered by an active listing are
                shown.
              </p>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {availableUnits.map((unit) => (
                  <label
                    key={unit.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
                  >
                    <input
                      type="checkbox"
                      checked={unitIds.includes(unit.id)}
                      onChange={(event) =>
                        setUnitIds((current) =>
                          event.target.checked
                            ? [...current, unit.id]
                            : current.filter((id) => id !== unit.id),
                        )
                      }
                      className="h-4 w-4 accent-emerald-700"
                    />
                    <span className="min-w-0 flex-1 truncate text-zinc-800 dark:text-zinc-200">
                      {unit.label}
                    </span>
                    <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {money(unit.rent)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={returnToProperties}
              className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                !title.trim() ||
                (!property.sourceListingId && !price.trim())
              }
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-zinc-900"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {saving ? 'Creating listing…' : 'Create listing'}
            </button>
          </div>
        </section>

        <aside className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Approved source property
          </p>
          <h3 className="mt-2 text-base font-semibold text-zinc-950 dark:text-white">
            {property.title}
          </h3>
          <p className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">
            {[property.address, property.area, property.state].filter(Boolean).join(', ')}
          </p>
          <dl className="mt-4 space-y-3 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                Assigned landlord
              </dt>
              <dd className="mt-0.5 font-medium text-zinc-900 dark:text-white">
                {property.ownerName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                Approved asking price
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-zinc-900 dark:text-white">
                {money(property.price)}
              </dd>
              <dd className="text-xs text-zinc-500 dark:text-zinc-400">
                {property.pricePeriod ? humanise(property.pricePeriod) : property.listingType}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                Listing type
              </dt>
              <dd className="mt-0.5 font-medium text-zinc-900 dark:text-white">
                {property.listingType}
              </dd>
            </div>
          </dl>
          <p className="mt-4 border-t border-zinc-200 pt-4 text-xs leading-5 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            Your marketing record references this landlord-owned property. It does
            not create a second property asset.
          </p>
        </aside>
      </form>
    </div>
  );
}
