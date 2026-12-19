'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Circle,
  BedDouble,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  Save,
  Banknote,
  FileText,
  Home,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Megaphone,
  Pencil,
  Plus,
  ArrowRight,
  Star,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import Architecture from '../../_portfolio/Architecture';

import { ErrorDialog, SuccessDialog } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { Editor, e } from '../../_portfolio/Editor';
import { Empty, SearchBox, s } from '../../_portfolio/Workspace';
import { count, label as pretty } from '../../_portfolio/model';
import FeeBreakdown from './FeeBreakdown';
import ShortletDetails, { type ShortletDetailsValue } from './ShortletDetails';

type ListingUnit = {
  id: string;
  listingId: string;
  unitNumber: string;
  buildingName: string | null;
  type: string;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  rent: string;
  cautionDeposit: string | null;
  serviceCharge: string | null;
  listingTitle: string;
  listingType: string;
  propertyType: string | null;
  address: string;
  area: string;
  state: string;
};
export type Props = {
  draftKey: string;
  vacantUnits: ListingUnit[];
  registeredSpaces?: Array<{
    id: string;
    name: string;
    identifier: string;
    capacity: number | null;
    propertyId: string;
    property: { name: string; address: string; city: string; state: string; category: string };
    category: { spaceType: string };
  }>;
  initialUnitId?: string;
  initialSpaceId?: string;
  basePath?: string;
  newPropertyHref?: string;
  propertiesHref?: string;
  successHref?: string;
  publishBlocked?: boolean;
};
const schema = z.object({
  title: z.string().min(5, 'Give the listing a clear title').max(100),
  description: z
    .string()
    .min(50, 'Add at least 50 characters so buyers can understand the property')
    .max(5000),
  listingType: z.enum(['rent', 'sale', 'short_let', 'share', 'commercial']),
  propertyType: z
    .enum(['apartment', 'house', 'duplex', 'land', 'office', 'shop', 'warehouse'])
    .optional(),
  address: z.string().min(5, 'Address is required'),
  area: z.string().min(2, 'Area is required'),
  state: z.string().min(2),
  price: z
    .number({ invalid_type_error: 'Enter a price greater than 0' })
    .positive('Enter a price greater than 0'),
  pricePeriod: z.enum(['night', 'month', 'year', 'total']).optional(),
  cautionDeposit: z.number().nonnegative().optional(),
  serviceCharge: z.number().nonnegative().optional(),
  bedrooms: z.number().int().nonnegative().optional(),
  bathrooms: z.number().int().nonnegative().optional(),
  toilets: z.number().int().nonnegative().optional(),
  sizeSqm: z.number().positive().optional(),
  furnished: z.boolean(),
  amenities: z.array(z.string()),
});
type FormValues = z.infer<typeof schema>;
const categories = [
  { id: 'rent', label: 'Rent', description: 'Long-term rental', icon: Home },
  {
    id: 'sale',
    label: 'Sale',
    description: 'Transfer ownership',
    icon: Banknote,
  },
  {
    id: 'short_let',
    label: 'Shortlet',
    description: 'Nightly accommodation',
    icon: Star,
  },
  {
    id: 'commercial',
    label: 'Commercial',
    description: 'Shop, office or business',
    icon: Store,
  },
  {
    id: 'share',
    label: 'Room share',
    description: 'Shared accommodation',
    icon: BedDouble,
  },
] as const;
const amenities = [
  'Parking',
  'Water supply',
  'Security',
  'Electricity',
  'Generator',
  'Air conditioning',
  'Internet',
  'Swimming pool',
  'Gym',
  'Elevator',
  'Balcony',
  'Fitted kitchen',
];
const naira = (n: number) => `₦${Number.isFinite(n) ? n.toLocaleString('en-NG') : '0'}`;
function Section({
  id,
  icon: Icon,
  title,
  hint,
  children,
}: {
  id: string;
  icon: typeof Home;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id}>
      <h2>
        <Icon size={18} />
        {title}
      </h2>
      <p>{hint}</p>
      {children}
    </section>
  );
}
const optionalNumber = (value: string | number) =>
  value === '' || value == null ? undefined : Number(value);
export default function AddListingClient({
  draftKey,
  vacantUnits,
  registeredSpaces = [],
  initialUnitId = '',
  initialSpaceId = '',
  basePath = '/dashboard/landlord',
  newPropertyHref,
  propertiesHref,
  successHref,
  publishBlocked = false,
}: Props) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const [selectedUnitId, setSelectedUnitId] = useState(initialUnitId);
  const [selectedSpaceId, setSelectedSpaceId] = useState(initialUnitId ? '' : initialSpaceId);
  const [groupId, setGroupId] = useState('');
  const [query, setQuery] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [photosFailed, setPhotosFailed] = useState(false);
  const [errorDialog, setErrorDialog] = useState<string | null>(null);
  const [planLimit, setPlanLimit] = useState(false);
  const [successRoute, setSuccessRoute] = useState<string | null>(null);

  const [showReviewErrors, setShowReviewErrors] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [inventoryFilter, setInventoryFilter] = useState('all');
  const [shortletDetails, setShortletDetails] = useState<ShortletDetailsValue>({
    property_structure: 'apartment',
    privacy_type: 'entire_place',
    guests_count: 1,
    beds_count: 1,
    booking_model: 'review_first_3_then_instant',
  });
  const [images, setImages] = useState<{ id: string; url: string; file: File }[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      listingType: 'rent',
      propertyType: 'apartment',
      address: '',
      area: '',
      state: 'Lagos',
      price: 0,
      pricePeriod: 'month',
      bedrooms: 0,
      bathrooms: 0,
      toilets: 0,
      furnished: false,
      amenities: [],
    },
  });
  const type = useWatch({ control: form.control, name: 'listingType' });
  const values = useWatch({ control: form.control });
  const unit = vacantUnits.find((item) => item.id === selectedUnitId);
  const space = registeredSpaces.find((item) => item.id === selectedSpaceId);
  const isHotel = type === 'short_let' && shortletDetails.property_structure === 'hotel';
  // Every listing starts from one property-register inventory selector.
  // The API still accepts unitId and spaceId so existing records remain compatible.

  const filteredUnits = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return vacantUnits.filter((item) => {
      const matchesSearch =
        `${item.listingTitle} ${item.area} ${item.state} ${item.unitNumber} ${item.buildingName ?? ''}`
          .toLowerCase()
          .includes(needle);
      const matchesType = inventoryFilter === 'all' || item.type === inventoryFilter;
      return matchesSearch && matchesType;
    });
  }, [vacantUnits, query, inventoryFilter]);
  const filteredSpaces = useMemo(
    () =>
      registeredSpaces.filter((item) => {
        const matchesSearch =
          `${item.property.name} ${item.name} ${item.identifier} ${item.property.address} ${item.property.city} ${item.property.state}`
            .toLowerCase()
            .includes(query.trim().toLowerCase());
        const matchesType =
          inventoryFilter === 'all' || item.category.spaceType === inventoryFilter;
        return matchesSearch && matchesType;
      }),
    [registeredSpaces, query, inventoryFilter]
  );
  const inventoryGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        id: string;
        name: string;
        address: string;
        area: string;
        state: string;
        units: ListingUnit[];
        spaces: typeof registeredSpaces;
      }
    >();
    filteredUnits.forEach((item) => {
      const existing = groups.get(item.listingId) ?? {
        id: item.listingId,
        name: item.listingTitle,
        address: item.address,
        area: item.area,
        state: item.state,
        units: [],
        spaces: [],
      };
      existing.units.push(item);
      groups.set(item.listingId, existing);
    });
    filteredSpaces.forEach((item) => {
      const existing = groups.get(item.propertyId) ?? {
        id: item.propertyId,
        name: item.property.name,
        address: item.property.address,
        area: item.property.city,
        state: item.property.state,
        units: [],
        spaces: [],
      };
      existing.spaces.push(item);
      groups.set(item.propertyId, existing);
    });
    return Array.from(groups.values());
  }, [filteredUnits, filteredSpaces]);
  const hasSelectedInventory = Boolean(unit || space);
  const shortletDetailsReady =
    type !== 'short_let' ||
    (Boolean(shortletDetails.privacy_type) &&
      Boolean(shortletDetails.guests_count) &&
      Boolean(shortletDetails.beds_count));
  const shortletReady = shortletDetailsReady && (type !== 'short_let' || images.length >= 5);
  const previewTitle = type === 'short_let' ? values.title?.slice(0, 50) : values.title;
  const priceLabel =
    values.price && values.price > 0
      ? naira(values.price) + (type === 'sale' ? '' : ' / ' + (values.pricePeriod || 'month'))
      : '';
  const readinessChecks = [
    { label: 'Property selected', step: 0, ok: hasSelectedInventory },
    {
      label: 'Property details',
      step: 0,
      ok: Boolean((values.title?.trim().length ?? 0) >= 5 && values.propertyType),
    },
    {
      label: 'Pricing',
      step: 1,
      ok: Boolean(values.price && values.price > 0 && shortletDetailsReady),
    },
    {
      label: 'Photos uploaded',
      step: 2,
      ok: type === 'short_let' ? images.length >= 5 : images.length > 0,
    },
    {
      label: 'Location',
      step: 2,
      ok: Boolean(
        (values.address?.trim().length ?? 0) >= 5 &&
        (values.area?.trim().length ?? 0) >= 2 &&
        (values.state?.trim().length ?? 0) >= 2
      ),
    },
    { label: 'Description', step: 2, ok: Boolean((values.description?.trim().length ?? 0) >= 50) },
  ];
  const completed = readinessChecks.filter((item) => item.ok).length;
  const readiness = Math.round((completed / readinessChecks.length) * 100);
  const group =
    inventoryGroups.find((item) => item.id === (groupId || unit?.listingId || space?.propertyId)) ??
    inventoryGroups[0];
  const types = Array.from(
    new Set([
      ...vacantUnits.map((u) => u.type),
      ...registeredSpaces.map((s) => s.category.spaceType),
    ])
  ).sort();
  const restored = useRef('');
  const initialized = useRef(false);
  const [validation, setValidation] = useState('');

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (
        !draft.values ||
        (initialUnitId && draft.selectedUnitId !== initialUnitId) ||
        (initialSpaceId && draft.selectedSpaceId !== initialSpaceId)
      )
        return;
      const savedUnit = vacantUnits.find((u) => u.id === draft.selectedUnitId);
      const savedSpace = registeredSpaces.find((s) => s.id === draft.selectedSpaceId);
      if ((draft.selectedUnitId && !savedUnit) || (draft.selectedSpaceId && !savedSpace)) return;
      restored.current = savedUnit?.id || savedSpace?.id || '';
      form.reset(draft.values);
      setSelectedUnitId(savedUnit?.id || '');
      setSelectedSpaceId(savedUnit ? '' : savedSpace?.id || '');
      if (draft.shortletDetails) setShortletDetails(draft.shortletDetails);
      setSavedAt(draft.savedAt || null);
    } catch {
      /* Ignore corrupt or inaccessible browser storage. */
    }
  }, [draftKey, form, initialSpaceId, initialUnitId, registeredSpaces, vacantUnits]);

  useEffect(() => {
    const item = unit || space;
    if (!item || restored.current === item.id) return;
    restored.current = item.id;
    if (space) {
      form.setValue('title', [space.property.name, space.name || space.identifier].join(' – '));
      form.setValue('address', space.property.address);
      form.setValue('area', space.property.city);
      form.setValue('state', space.property.state);
      form.setValue('price', 0);
      form.setValue('cautionDeposit', undefined);
      form.setValue('serviceCharge', undefined);
      form.setValue('bedrooms', 0);
      form.setValue('bathrooms', 0);
      form.setValue('sizeSqm', undefined);
      const candidate = space.category.spaceType.toLowerCase();
      const propertyType = schema.shape.propertyType.safeParse(candidate);
      form.setValue('propertyType', propertyType.success ? propertyType.data : 'apartment');
    }
    if (!unit) return;
    form.setValue('title', unit.listingTitle);
    form.setValue('propertyType', (unit.propertyType || 'apartment') as FormValues['propertyType']);
    form.setValue('address', unit.address);
    form.setValue('area', unit.area);
    form.setValue('state', unit.state || 'Lagos');
    form.setValue('price', Number(unit.rent || 0));
    form.setValue('cautionDeposit', unit.cautionDeposit ? Number(unit.cautionDeposit) : undefined);
    form.setValue('serviceCharge', unit.serviceCharge ? Number(unit.serviceCharge) : undefined);
    form.setValue('bedrooms', unit.bedrooms ?? 0);
    form.setValue('bathrooms', unit.bathrooms ?? 0);
    form.setValue('sizeSqm', unit.sizeSqm ? Number(unit.sizeSqm) : undefined);
  }, [unit, space, form]);
  useEffect(() => {
    const period = form.getValues('pricePeriod');
    if (type === 'short_let') form.setValue('pricePeriod', 'night');
    else if (type === 'sale') form.setValue('pricePeriod', 'total');
    else if (period === 'night' || period === 'total') form.setValue('pricePeriod', 'month');
  }, [type, form]);
  const saveLocal = useCallback(
    (manual = true) => {
      try {
        const now = new Date().toISOString();
        window.localStorage.setItem(
          draftKey,
          JSON.stringify({
            values: form.getValues(),
            selectedUnitId,
            selectedSpaceId,
            shortletDetails,
            savedAt: now,
          })
        );
        setSavedAt(now);
        if (manual)
          toast({
            title: 'Draft saved',
            description: 'Details are saved on this device. Add photos again when you return.',
          });
      } catch {
        if (manual) setErrorDialog('Your browser could not store this draft.');
      }
    },
    [draftKey, form, selectedSpaceId, selectedUnitId, shortletDetails, toast]
  );
  useEffect(() => {
    if (submitting || successRoute || (!hasSelectedInventory && !values.title)) return;
    const timer = window.setTimeout(() => saveLocal(false), 900);
    return () => window.clearTimeout(timer);
  }, [values, hasSelectedInventory, saveLocal, submitting, successRoute]);
  useEffect(() => {
    setValidation('');
  }, [currentStep]);
  const addFiles = (list: FileList | File[]) => {
    const all = Array.from(list);
    const valid = all
      .filter((file) => file.type.startsWith('image/') && file.size <= 10 * 1024 * 1024)
      .slice(0, 10 - images.length);
    setImages((prev) => [
      ...prev,
      ...valid.map((file) => ({
        id: `${file.name}-${file.lastModified}-${Math.random()}`,
        url: URL.createObjectURL(file),
        file,
      })),
    ]);
    if (valid.length < all.length)
      toast({
        title: 'Some photos were skipped',
        description: 'Use JPG, PNG or WebP images under 10MB each.',
        variant: 'destructive',
      });
  };
  const uploadImages = async (listingId: string) => {
    for (const [index, item] of images.entries()) {
      const body = new FormData();
      body.append('file', item.file);
      body.append('setCover', String(index === 0));
      const response = await fetch(`/api/listings/${listingId}/images`, {
        method: 'POST',
        body,
      });
      if (!response.ok) throw new Error('Photo upload failed');
    }
  };
  const goToNext = async () => {
    let valid = true;
    if (currentStep === 0)
      valid =
        hasSelectedInventory &&
        (await form.trigger([
          'title',
          'propertyType',
          'bedrooms',
          'bathrooms',
          'toilets',
          'sizeSqm',
        ]));
    if (currentStep === 1)
      valid =
        (await form.trigger(['price', 'serviceCharge', 'cautionDeposit'])) && shortletDetailsReady;
    if (currentStep === 2)
      valid =
        (type === 'short_let' ? images.length >= 5 : images.length > 0) &&
        (await form.trigger(['address', 'area', 'description', 'state']));
    const messages = reviewIssues.filter((item) => item.step === currentStep);
    if (!valid || messages.length) {
      setValidation(
        messages.map((item) => item.label).join('. ') ||
          'Check the numbers you entered. Use positive sizes and non-negative charges and room counts.'
      );
      return;
    }
    setCurrentStep((step) => Math.min(step + 1, 3));
  };
  const goToPrevious = () => setCurrentStep((step) => Math.max(step - 1, 0));
  const submit = async (status: 'active' | 'draft') => {
    const valid = await form.trigger();
    if (!valid || reviewIssues.length || !shortletReady) {
      setShowReviewErrors(true);
      toast({
        title: 'A few details are missing',
        description: reviewIssues.length
          ? `Missing: ${reviewIssues.map((issue) => issue.label.toLowerCase()).join('; ')}.`
          : 'One or more values are invalid. Check the title, price, address, area, state, and description fields.',
        variant: 'destructive',
      });
      return;
    }
    setSubmitting(true);
    try {
      const base = form.getValues();
      const payload =
        type === 'short_let'
          ? {
              listingType: 'short_let',
              status,
              title: base.title.slice(0, 50),
              description: shortletDetails.stay_description || base.description,
              amenities: base.amenities,
              address: base.address,
              location: {
                formatted_address: base.address,
                coordinates: shortletDetails.location
                  ? {
                      lat: shortletDetails.location.lat,
                      lng: shortletDetails.location.lng,
                    }
                  : { lat: 6.5244, lng: 3.3792 },
                show_precise_location: shortletDetails.location?.show_precise_location ?? true,
              },
              property_structure: shortletDetails.property_structure ?? 'apartment',
              privacy_type: shortletDetails.privacy_type ?? 'entire_place',
              floor_plan: {
                guests_count: shortletDetails.guests_count ?? 1,
                bedrooms_count: base.bedrooms ?? 0,
                beds_count: shortletDetails.beds_count ?? base.bedrooms ?? 1,
                bathrooms_count: base.bathrooms && base.bathrooms >= 0.5 ? base.bathrooms : 0.5,
              },
              photos: images.map((image, index) => ({
                photo_id: image.id,
                url: image.url,
                is_cover: index === 0,
                order: index,
              })),
              house_rules: shortletDetails.house_rules,
              highlights: shortletDetails.highlights,
              bedroom_furnishings: shortletDetails.bedroom_furnishings,
              booking_model: shortletDetails.booking_model,
              pricing: {
                currency: 'NGN',
                base_price: base.price,
                weekend_pricing: shortletDetails.weekend_pricing,
              },
              discounts: shortletDetails.discounts,
              safety_disclosures: shortletDetails.safety_disclosures,
              unitId: selectedUnitId || undefined,
              spaceId: selectedSpaceId || undefined,
            }
          : {
              ...base,
              status,
              unitId: selectedUnitId || undefined,
              spaceId: selectedSpaceId || undefined,
              amenities: base.amenities || [],
            };
      const res = await fetch('/api/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      setPlanLimit(data?.code === 'FEATURE_GATED');
      if (!res.ok)
        throw new Error(data?.message || data?.error || 'We could not save this listing.');
      if (images.length) await uploadImages(data.id).catch(() => setPhotosFailed(true));
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        /* Storage is optional. */
      }
      setSuccessRoute(successHref ?? `${basePath}/listing/${data.id}`);
    } catch (error) {
      setErrorDialog(error instanceof Error ? error.message : 'We could not save this listing.');
    } finally {
      setSubmitting(false);
    }
  };
  const reviewIssues = [
    ...(!hasSelectedInventory ? [{ label: 'Select a property space', step: 0 }] : []),
    ...(!values.title || values.title.trim().length < 5
      ? [{ label: 'Add a listing title (at least 5 characters)', step: 0 }]
      : []),
    ...(!Number.isFinite(values.price) || (values.price ?? 0) <= 0
      ? [{ label: 'Enter a price greater than 0', step: 1 }]
      : []),
    ...(type === 'short_let' && images.length < 5
      ? [{ label: `Add at least 5 photos (${images.length}/5 added)`, step: 2 }]
      : []),
    ...(type !== 'short_let' && images.length < 1
      ? [{ label: 'Add at least 1 photo', step: 2 }]
      : []),
    ...(!values.address || values.address.trim().length < 5
      ? [{ label: 'Add an address (at least 5 characters)', step: 2 }]
      : []),
    ...(!values.area || values.area.trim().length < 2 ? [{ label: 'Add an area', step: 2 }] : []),
    ...(!values.state || values.state.trim().length < 2
      ? [{ label: 'Select a state', step: 2 }]
      : []),
    ...(!values.description || values.description.trim().length < 50
      ? [
          {
            label: `Add a description (${values.description?.trim().length ?? 0}/50 characters)`,
            step: 2,
          },
        ]
      : []),
    ...(type === 'short_let' && !shortletDetailsReady
      ? [{ label: 'Complete the shortlet stay details', step: 1 }]
      : []),
  ];

  if (!vacantUnits.length && !registeredSpaces.length)
    return (
      <div className={s.workspace}>
        <h1>{copyText('common.createListing')}</h1>
        <section className={e.noSpaces}>
          <div>
            <Architecture panorama />
          </div>
          <h2>No available spaces</h2>
          <p>Register a property or add an available space before creating a listing.</p>
          <div className={s.actions}>
            <Link className={s.btn} href={propertiesHref ?? basePath + '/properties'}>
              {copyText('workspace.viewProperties')}
            </Link>
            <Link className={s.primary} href={newPropertyHref ?? basePath + '/properties/new'}>
              <Plus size={16} />
              {copyText('common.addProperty')}
            </Link>
          </div>
        </section>
      </div>
    );
  return (
    <>
      <Editor
        title={copyText('common.createListing')}
        back={propertiesHref ?? basePath + '/properties'}
        step={currentStep}
        steps={['Property details', 'Pricing & terms', 'Photos & features', 'Review & publish']}
        goTo={setCurrentStep}
        category={
          space?.property.category ?? (type === 'commercial' ? 'commercial' : 'residential')
        }
        photo={images[0]?.url}
        name={previewTitle || 'Marketplace listing'}
        detail={[
          categories.find((item) => item.id === type)?.label,
          space?.identifier || unit?.unitNumber,
          values.area,
          values.state,
        ]
          .filter(Boolean)
          .join(' · ')}
        price={priceLabel}
        blocked={publishBlocked}
        actions={
          <>
            <small role="status">
              {savedAt
                ? 'Saved on this device · ' +
                  new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Local draft'}
            </small>
            <button className={s.btn} disabled={submitting} onClick={() => saveLocal()}>
              <Save size={16} />
              {copyText('common.saveDraft')}
            </button>
          </>
        }
        sidebar={
          <details className={e.readiness} key={currentStep}>
            <summary>
              Listing checks{' '}
              <span>
                {completed} of {readinessChecks.length}
              </span>
              <ChevronDown size={16} />
              <progress max={100} value={readiness} aria-label="Listing completeness" />
            </summary>
            {readinessChecks.map((check) => (
              <button
                data-complete={check.ok}
                key={check.label}
                onClick={() => setCurrentStep(check.step)}
              >
                {check.ok ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                {check.label}
              </button>
            ))}
          </details>
        }
        footer={
          <>
            <button
              className={s.btn}
              disabled={submitting}
              onClick={currentStep === 0 ? () => router.back() : goToPrevious}
            >
              <ArrowLeft size={16} />
              {copyText('common.back')}
            </button>
            {currentStep < 3 ? (
              <button className={s.primary} onClick={goToNext}>
                {copyText('common.continue')} <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className={s.primary}
                disabled={submitting}
                onClick={() => submit(publishBlocked ? 'draft' : 'active')}
              >
                {submitting && <Loader2 size={16} className="animate-spin" />}
                {publishBlocked ? copyText('common.saveDraft') : copyText('operations.publishListing')}
                <ChevronRight size={16} />
              </button>
            )}
          </>
        }
      >
        {currentStep === 0 && (
          <>
            <section>
              <h2>
                <Store size={18} />
                {copyText('workflow.listingType')}
              </h2>
              <p>Choose how you want to offer this space.</p>
              <div className={e.options}>
                {categories.map(({ id, label, description, icon: Icon }) => (
                  <button
                    key={id}
                    aria-pressed={type === id}
                    title={description}
                    onClick={() => form.setValue('listingType', id)}
                  >
                    <Icon size={21} />
                    {label}
                  </button>
                ))}
              </div>
            </section>
            <section>
                 <h2>
                <Building2 size={18} />
                 {isHotel ? 'Choose a hotel room' : 'Choose a space'}
              </h2>
              <p>
                 {isHotel
                   ? 'Select the room that anchors this hotel listing. Other listed rooms can appear in the hotel tour.'
                   : <>{count(inventoryGroups.length, 'property', 'properties')} ·{' '}{count(filteredSpaces.length + filteredUnits.length, 'available space')}</>}
              </p>
              <div className={e.tools}>
                <SearchBox
                  query={query}
                  setQuery={setQuery}
                  placeholder="Search properties or units"
                />
                <select
                  aria-label="Space type"
                  value={inventoryFilter}
                  onChange={(event) => setInventoryFilter(event.target.value)}
                >
                  <option value="all">All space types</option>
                  {types.map((t) => (
                    <option key={t} value={t}>
                      {pretty(t)}
                    </option>
                  ))}
                </select>
              </div>
              {group ? (
                <div className={e.inventory}>
                  <div role="group" aria-label={copyText('navigation.properties')}>
                    {inventoryGroups.map((item) => (
                      <button
                        key={item.id}
                        aria-pressed={item.id === group.id}
                        onClick={() => setGroupId(item.id)}
                      >
                        <Building2 size={18} />
                        <span>
                          <strong>{item.name}</strong>
                          <small>
                            {[item.area, item.state].filter(Boolean).join(', ')} ·{' '}
                             {count(isHotel ? item.units.length : item.spaces.length + item.units.length, isHotel ? 'room' : 'space')}
                          </small>
                        </span>
                        <ChevronRight size={14} />
                      </button>
                    ))}
                  </div>
                  <label className={e.propertyPicker}>
                    {copyText('common.property')}
                    <select value={group.id} onChange={(event) => setGroupId(event.target.value)}>
                      {inventoryGroups.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.area}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div key={group.id} role="group" aria-label={'Spaces at ' + group.name}>
                    {group.units.map((item) => (
                      <button
                        key={item.id}
                        aria-pressed={selectedUnitId === item.id}
                        onClick={() => {
                          setSelectedUnitId(item.id);
                          setSelectedSpaceId('');
                          setValidation('');
                        }}
                      >
                        <span>
                          <strong>
                            {pretty(item.type)} · {item.unitNumber}
                          </strong>
                          <small>
                            {item.bedrooms ?? 0} bed · {item.bathrooms ?? 0} bath
                          </small>
                        </span>
                        {selectedUnitId === item.id ? (
                          <CheckCircle2 size={17} />
                        ) : (
                          <Circle size={17} />
                        )}
                      </button>
                    ))}
                     {!isHotel && group.spaces.map((item) => (
                      <button
                        key={item.id}
                        aria-pressed={selectedSpaceId === item.id}
                        onClick={() => {
                          setSelectedSpaceId(item.id);
                          setSelectedUnitId('');
                          setValidation('');
                        }}
                      >
                        <span>
                          <strong>{item.identifier}</strong>
                          <small>
                            {[
                              item.category.spaceType,
                              item.name !== item.identifier ? item.name : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        </span>
                        {selectedSpaceId === item.id ? (
                          <CheckCircle2 size={17} />
                        ) : (
                          <Circle size={17} />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <Empty
                  title="No matching spaces"
                  action={
                    <button
                      className={s.link}
                      onClick={() => {
                        setQuery('');
                        setInventoryFilter('all');
                      }}
                    >
                      Reset search
                    </button>
                  }
                />
              )}
              {hasSelectedInventory && (
                <small role="status" className="pt-2">
                   {isHotel ? 'Room selected · ' : 'Selected · '}{space?.property.name || unit?.listingTitle} ·{' '}
                  {space?.identifier || unit?.unitNumber}
                </small>
              )}
            </section>
            {type === 'short_let' && (
              <section className="mt-5">
                <h2><BedDouble size={18} /> Stay type</h2>
                <p>Choose hotel to switch the inventory selector to hotel rooms.</p>
                <select
                  className="field-select mt-3 max-w-sm"
                  value={shortletDetails.property_structure ?? 'apartment'}
                  onChange={(event) => setShortletDetails((current) => ({ ...current, property_structure: event.target.value }))}
                >
                  <option value="apartment">Apartment / serviced apartment</option>
                  <option value="house">House</option>
                  <option value="bed_and_breakfast">Bed &amp; breakfast</option>
                  <option value="hotel">Hotel</option>
                  <option value="guesthouse">Guesthouse</option>
                  <option value="tent">Tent / glamping</option>
                </select>
              </section>
            )}
          </>
        )}
        {currentStep === 2 && (
          <>
            <Section
              id="media"
              icon={ImageIcon}
              title={copyText('workflow.photos')}
              hint={`Add ${type === 'short_let' ? '5' : '1'} to 10 photos. Drag to reorder or choose a cover. Local drafts don’t include photos.`}
            >
              <div
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  addFiles(event.dataTransfer.files);
                }}
                className={e.dropzone}
              >
                <Upload className="mx-auto h-6 w-6 text-emerald-600" />
                <p className="mt-2 text-sm font-medium">Drop photos here</p>
                <p className="mt-1 text-xs text-zinc-500">
                  JPG, PNG or WebP · up to 10MB each · {images.length}/10 added
                </p>
                <button
                  type="button"
                  className={s.btn + ' mt-4'}
                  onClick={() => fileInput.current?.click()}
                >
                  <Plus size={16} />
                  Choose photos
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files) addFiles(event.target.files);
                    event.currentTarget.value = '';
                  }}
                />
              </div>
              {images.length > 0 && (
                <div className={e.photos}>
                  {images.map((image, index) => (
                    <div
                      key={image.id}
                      draggable
                      onDragStart={() => setDragIndex(index)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => {
                        if (dragIndex === null || dragIndex === index) return;
                        setImages((current) => {
                          const next = [...current];
                          const [moved] = next.splice(dragIndex, 1);
                          next.splice(index, 0, moved);
                          return next;
                        });
                        setDragIndex(null);
                      }}
                      className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
                    >
                      <img
                        src={image.url}
                        alt={`Listing photo ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {index === 0 && (
                        <span className="absolute left-2 top-2 rounded bg-zinc-950/75 px-2 py-1 text-xs font-medium text-[#fff]">
                          <Star className="mr-1 inline h-3 w-3" />
                          Cover
                        </span>
                      )}
                      {index > 0 && (
                        <button
                          type="button"
                          aria-label={`Make photo ${index + 1} the cover`}
                          className="absolute bottom-2 left-2 rounded bg-white px-2 py-1 text-xs font-medium text-zinc-900"
                          onClick={() =>
                            setImages((current) => [
                              image,
                              ...current.filter((item) => item.id !== image.id),
                            ])
                          }
                        >
                          Set cover
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove photo ${index + 1}`}
                        onClick={() =>
                          setImages((current) =>
                            current.filter((_, itemIndex) => itemIndex !== index)
                          )
                        }
                        className="absolute right-2 top-2 rounded bg-white/90 p-1.5 text-zinc-700 transition hover:bg-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </>
        )}
        {currentStep === 0 && (
          <>
            <Section
              id="details"
              icon={FileText}
              title={copyText('common.propertyDetails')}
              hint="Check the details people will see on the marketplace."
            >
              <div className={e.fields}>
                <label className={e.full}>
                  <span className="field-label">Listing title *</span>
                  <input
                    {...form.register('title')}
                    placeholder="e.g. Bright 3-bed apartment in Lekki Phase 1"
                  />
                  {form.formState.errors.title && (
                    <span className="field-error">{form.formState.errors.title.message}</span>
                  )}
                </label>
                <label>
                  <span className="field-label">{copyText('common.propertyType')}</span>
                  <select {...form.register('propertyType')} className="field-select">
                    <option value="apartment">{copyText('common.apartment')}</option>
                    <option value="house">{copyText('common.house')}</option>
                    <option value="duplex">{copyText('public.duplex')}</option>
                    <option value="land">{copyText('navigation.land')}</option>
                    <option value="office">{copyText('public.office')}</option>
                    <option value="shop">{copyText('public.shop')}</option>
                    <option value="warehouse">{copyText('public.warehouse')}</option>
                  </select>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label>
                    <span className="field-label">{copyText('common.beds')}</span>
                    <input
                      type="number"
                      min="0"
                      {...form.register('bedrooms', { setValueAs: optionalNumber })}
                    />
                  </label>
                  <label>
                    <span className="field-label">{copyText('discovery.baths')}</span>
                    <input
                      type="number"
                      min="0"
                      {...form.register('bathrooms', { setValueAs: optionalNumber })}
                    />
                  </label>
                  <label>
                    <span className="field-label">{copyText('discovery.toilets')}</span>
                    <input
                      type="number"
                      min="0"
                      {...form.register('toilets', { setValueAs: optionalNumber })}
                    />
                  </label>
                </div>
                <label>
                  <span className="field-label">Floor area (sqm)</span>
                  <input
                    type="number"
                    min="0"
                    {...form.register('sizeSqm', { setValueAs: optionalNumber })}
                  />
                </label>
                <label>
                  <span className="field-label">{copyText('common.furnishing')}</span>
                  <select
                    {...form.register('furnished', {
                      setValueAs: (value) => value === 'true',
                    })}
                    className="field-select"
                  >
                    <option value="false">{copyText('discovery.unfurnished')}</option>
                    <option value="true">{copyText('common.furnished')}</option>
                  </select>
                </label>
              </div>
            </Section>
          </>
        )}
        {currentStep === 1 && (
          <>
            <Section
              id="pricing"
              icon={Banknote}
              title={`${type === 'sale' ? 'Sale' : type === 'short_let' ? 'Shortlet' : type === 'commercial' ? 'Commercial' : type === 'share' ? 'Room share' : 'Rental'} pricing & terms`}
              hint={
                type === 'short_let'
                  ? 'Set the price per night. Shortlet bookings use the standard refundable deposit.'
                  : type === 'sale'
                    ? 'Enter the full asking price.'
                    : 'Set the advertised price and any additional charges.'
              }
            >
              <div className={e.fields}>
                <label>
                  <span className="field-label">
                    {type === 'sale'
                      ? copyText('workflow.asking')
                      : type === 'short_let'
                        ? 'Nightly rate'
                        : copyText('common.price')}{' '}
                    *
                  </span>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-sm text-zinc-500">₦</span>
                    <input
                      type="number"
                      min="0"
                      className="pl-7"
                      aria-invalid={Boolean(form.formState.errors.price)}
                      {...form.register('price', { valueAsNumber: true })}
                    />
                  </div>
                  {form.formState.errors.price && (
                    <span className="field-error">{form.formState.errors.price.message}</span>
                  )}
                </label>
                <label>
                  <span className="field-label">{copyText('operations.paymentFrequency')}</span>
                  <select {...form.register('pricePeriod')} className="field-select">
                    {type === 'short_let' ? (
                      <option value="night">Per night</option>
                    ) : type === 'sale' ? (
                      <option value="total">One-time purchase</option>
                    ) : (
                      <>
                        <option value="month">{copyText('discovery.perMonth')}</option>
                        <option value="year">Per year</option>
                      </>
                    )}
                  </select>
                </label>
                {type !== 'sale' && type !== 'short_let' && (
                  <>
                    <label>
                      <span className="field-label">Refundable deposit</span>
                      <input
                        type="number"
                        min="0"
                        {...form.register('cautionDeposit', {
                          setValueAs: optionalNumber,
                        })}
                      />
                    </label>
                    <label>
                      <span className="field-label">{copyText('common.serviceCharge')}</span>
                      <input
                        type="number"
                        min="0"
                        {...form.register('serviceCharge', {
                          setValueAs: optionalNumber,
                        })}
                      />
                    </label>
                  </>
                )}
                <div className={e.full}>
                  <FeeBreakdown
                    monthlyRent={values.price ?? 0}
                    pricePeriod={values.pricePeriod}
                    listingType={type}
                  />
                </div>
              </div>
            </Section>
            {type === 'short_let' && (
              <ShortletDetails value={shortletDetails} onChange={setShortletDetails} />
            )}
          </>
        )}
        {currentStep === 2 && (
          <>
            <Section
              id="location"
              icon={MapPin}
              title={copyText('common.location')}
              hint="Check the address for this listing."
            >
              <div className={e.fields}>
                <label className={e.full}>
                  <span className="field-label">Street address *</span>
                  <input
                    aria-invalid={Boolean(form.formState.errors.address)}
                    {...form.register('address')}
                  />
                  {form.formState.errors.address && (
                    <span className="field-error">{form.formState.errors.address.message}</span>
                  )}
                </label>
                <label>
                  <span className="field-label">Area / neighbourhood *</span>
                  <input
                    aria-invalid={Boolean(form.formState.errors.area)}
                    {...form.register('area')}
                  />
                  {form.formState.errors.area && (
                    <span className="field-error">{form.formState.errors.area.message}</span>
                  )}
                </label>
                <label>
                  <span className="field-label">{copyText('common.state')}</span>
                  <input {...form.register('state')} />
                </label>
              </div>
            </Section>
            <Section
              id="features"
              icon={Home}
              title="Amenities & features"
              hint="Select what is genuinely available at this property."
            >
              <div className={e.checks}>
                {amenities.map((amenity) => {
                  const active = (values.amenities || []).includes(amenity);
                  return (
                    <button
                      type="button"
                      key={amenity}
                      aria-pressed={active}
                      onClick={() =>
                        form.setValue(
                          'amenities',
                          active
                            ? (values.amenities || []).filter((item) => item !== amenity)
                            : [...(values.amenities || []), amenity]
                        )
                      }
                      className={`rounded-md border px-3 py-2 text-left text-sm ${active ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/10 dark:text-emerald-300' : 'border-zinc-200 dark:border-zinc-800'}`}
                    >
                      {active && <Check className="inline mr-1" size={14} />}
                      {amenity}
                    </button>
                  );
                })}
              </div>
            </Section>
            <Section
              id="marketing"
              icon={Megaphone}
              title={copyText('common.description')}
              hint="Be specific about the home, the neighbourhood and what makes it a good fit."
            >
              <label>
                <span className="field-label">Description *</span>
                <textarea
                  rows={6}
                  maxLength={5000}
                  placeholder="Describe the property, light, layout, access, neighbourhood and nearby landmarks…"
                  {...form.register('description')}
                />
                <span className="mt-1 block text-right text-xs text-zinc-500">
                  {values.description?.length || 0}/5,000
                </span>
                {form.formState.errors.description && (
                  <span className="field-error">{form.formState.errors.description.message}</span>
                )}
              </label>
            </Section>
          </>
        )}
        {currentStep === 3 && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div>
                <h2 className="text-base font-semibold">Marketplace preview</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Check your photos, price and details before publishing.
                </p>
              </div>
              <button className={s.btn} type="button" onClick={() => setCurrentStep(0)}>
                <Pencil size={15} />
                {copyText('workflow.edit')}
              </button>
            </div>
            {showReviewErrors && reviewIssues.length > 0 && (
              <div
                className="rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10"
                role="alert"
              >
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  Complete these items before publishing
                </p>
                <div className="mt-2 space-y-2">
                  {reviewIssues.map((issue, index) => (
                    <button
                      key={`${issue.label}-${index}`}
                      type="button"
                      onClick={() => setCurrentStep(issue.step)}
                      className="block text-left text-sm text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-950 dark:text-amber-200"
                    >
                      {issue.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Gallery images={images} />
            <div className={e.previewHead}>
              <div>
                <h3>{previewTitle || copyText('workspace.untitledListing')}</h3>
                <p>
                  <MapPin size={15} />
                  {[values.area, values.state].filter(Boolean).join(', ') || 'Area not added'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                aria-label={'Edit price ' + priceLabel}
              >
                {priceLabel || 'Set price'} <Pencil size={14} />
              </button>
            </div>
            <div className={e.specs}>
              <span>{categories.find((c) => c.id === type)?.label}</span>
              {values.propertyType && <span>{pretty(values.propertyType)}</span>}
              {!!values.bedrooms && <span>{count(values.bedrooms, 'bedroom')}</span>}
              {!!values.bathrooms && <span>{count(values.bathrooms, 'bathroom')}</span>}
              {!!values.sizeSqm && <span>{values.sizeSqm} m²</span>}
              {type === 'short_let' && shortletDetails.guests_count && (
                <span>{count(shortletDetails.guests_count, 'guest')}</span>
              )}
              {type === 'short_let' && !!shortletDetails.beds_count && (
                <span>{count(shortletDetails.beds_count, 'bed')}</span>
              )}
              {values.furnished && <span>{copyText('common.furnished')}</span>}
            </div>
            <div>
              <h3>{copyText('discovery.aboutThisProperty')}</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                {(type === 'short_let' && shortletDetails.stay_description) ||
                  values.description ||
                  'Add a description.'}
              </p>
            </div>
            {type === 'short_let' && !!shortletDetails.house_rules?.length && (
              <div>
                <h3>{copyText('discovery.houseRules')}</h3>
                <ul className="mt-2 grid gap-1 text-sm text-muted-foreground">
                  {shortletDetails.house_rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}
            {values.amenities?.length ? (
              <div>
                <h3>{copyText('common.amenities')}</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {values.amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                    >
                      {amenity}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        )}
        {validation && (
          <p className={e.error} role="alert">
            {validation}
          </p>
        )}
      </Editor>
      <ErrorDialog
        open={Boolean(errorDialog)}
        onOpenChange={(open) => { if (!open) { setErrorDialog(null); setPlanLimit(false); } }}
        title="Could not save listing"
        description={planLimit ? <>{errorDialog} <a className="underline" href="/subscription" target="_blank" rel="noopener noreferrer">Review plans</a></> : errorDialog || 'Review the listing details and try again.'}
      />
      <SuccessDialog
        open={Boolean(successRoute)}
        onOpenChange={(open) => !open && setSuccessRoute(null)}
        onAction={() => successRoute && router.push(successRoute)}
        title={publishBlocked ? 'Draft saved' : 'Listing published'}
        description={
          photosFailed
            ? 'Some photos could not be uploaded. Open the listing to review them.'
            : publishBlocked
              ? 'Your listing is saved as a draft while onboarding is completed.'
              : 'Your listing is live on the marketplace.'
        }
        actionLabel={copyText('common.viewListing')}
      />
    </>
  );
}

function Gallery({ images }: { images: { url: string; id: string }[] }) {
  const [selected, setSelected] = useState(0);
  if (!images.length) return <div className={e.dropzone}>No cover photo added</div>;
  return (
    <div className={e.gallery}>
      <img src={images[selected].url} alt={`Listing photo ${selected + 1} of ${images.length}`} />
      {images.length > 1 && (
        <div>
          {images.map((item, i) => (
            <button
              type="button"
              key={item.id}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
            >
              <img src={item.url} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
