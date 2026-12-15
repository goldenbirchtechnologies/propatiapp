'use client';

import { useTranslations } from 'next-intl';
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  FileText,
  ImagePlus,
  Info,
  MapPin,
  Save,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { cn } from '@/lib/utils';
import type { UnitRecord } from '@/components/estate-portfolio/types';

type StepId = 'inventory' | 'details' | 'pricing' | 'media' | 'review';
type Purpose = 'rent' | 'commercial' | 'lease' | 'commercial_lease' | 'shortlet' | 'sale';
type MediaItem = { file: File; url: string; category: string; caption: string; uploaded?: boolean };
type DocumentItem = { file: File; type: string; uploaded?: boolean };

const STEPS: Array<{ id: StepId; label: string; shortLabel: string }> = [
  { id: 'inventory', label: 'Inventory', shortLabel: 'Inventory' },
  { id: 'details', label: 'Listing details', shortLabel: 'Details' },
  { id: 'pricing', label: 'Pricing & availability', shortLabel: 'Pricing' },
  { id: 'media', label: 'Media & documents', shortLabel: 'Media' },
  { id: 'review', label: 'Review & submit', shortLabel: 'Review' },
];

const PURPOSES: Array<{ value: Purpose; label: string; description: string; listingType: 'rent' | 'sale' | 'short_let' | 'commercial' }> = [
  { value: 'rent', label: 'Residential rental', description: 'Long-term residential occupancy with rent terms.', listingType: 'rent' },
  { value: 'commercial', label: 'Commercial rental', description: 'Office, shop or workspace with commercial terms.', listingType: 'commercial' },
  { value: 'lease', label: 'Residential lease', description: 'A longer-term residential lease with a defined start date.', listingType: 'rent' },
  { value: 'commercial_lease', label: 'Commercial lease', description: 'A commercial lease with negotiated conditions.', listingType: 'commercial' },
  { value: 'shortlet', label: 'Shortlet', description: 'Nightly stays with booking and guest settings.', listingType: 'short_let' },
  { value: 'sale', label: 'Property sale', description: 'One-time sale listing for eligible inventory.', listingType: 'sale' },
];

const AMENITY_GROUPS = [
  { label: 'Security', items: ['CCTV', 'Security personnel', 'Gated access', 'Access control', 'Security alarm'] },
  { label: 'Utilities', items: ['Water supply', 'Generator', 'Solar power', 'Backup electricity', 'Waste management'] },
  { label: 'Facilities', items: ['Swimming pool', 'Gym', 'Elevator', 'Parking', 'Garden', 'Playground'] },
  { label: 'Interior', items: ['Air conditioning', 'Fitted kitchen', 'Built-in wardrobes', 'Water heater', 'Balcony'] },
  { label: 'Connectivity', items: ['Internet', 'Broadband', 'Fibre connectivity'] },
];

const INITIAL_FORM = {
  purpose: 'rent' as Purpose,
  title: '',
  description: '',
  condition: 'good',
  furnishing: 'unfurnished',
  highlights: '',
  additionalFeatures: '',
  targetAudience: '',
  bedrooms: '',
  bathrooms: '',
  toilets: '',
  floorArea: '',
  floors: '',
  parkingSpaces: '',
  selectedAmenities: [] as string[],
  nearbyLandmarks: '',
  publicAddressVisibility: 'full',
  askingRent: '',
  paymentFrequency: 'year',
  currency: 'NGN',
  securityDeposit: '',
  agencyFee: '',
  serviceCharge: '',
  agreementFee: '',
  additionalFees: '',
  minimumDuration: '',
  maximumDuration: '',
  commencementDate: '',
  negotiation: 'allowed',
  paymentConditions: '',
  renewalConditions: '',
  otherTerms: '',
  nightlyRate: '',
  weeklyRate: '',
  monthlyRate: '',
  weekendPricing: '',
  cleaningFee: '',
  shortletSecurityDeposit: '',
  extraGuestCharge: '',
  extraServiceCharges: '',
  minimumStay: '1',
  maximumStay: '',
  guestCapacity: '2',
  adults: '2',
  children: '0',
  bedsCount: '',
  checkIn: '15:00',
  checkOut: '11:00',
  earlyCheckIn: 'By request',
  lateCheckout: 'By request',
  cancellationPolicy: 'moderate',
  bookingMethod: 'request',
  minimumNotice: '1',
  advanceWindow: '365',
};

type FormState = typeof INITIAL_FORM;

const inputClass = 'mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60';
const textareaClass = 'mt-1.5 min-h-28 w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20';
const secondaryButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50';
const primaryButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function optionalNumber(value: string) {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function splitLines(value: string) {
  return value.split(/[\n,]/).map((part) => part.trim()).filter(Boolean);
}

function formatNaira(value: string | number | null | undefined) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'Not set';
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

function purposeDefinition(value: Purpose) {
  return PURPOSES.find((purpose) => purpose.value === value) || PURPOSES[0];
}

function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return <label className={cn('block text-sm', className)}><span className="font-medium text-foreground">{label}</span>{hint && <span className="mt-1 block text-xs leading-5 text-muted-foreground">{hint}</span>}{children}</label>;
}

function SectionHeading({ title, description, icon: Icon }: { title: string; description?: string; icon?: typeof Building2 }) {
  return <div className="mb-5 flex items-start gap-3"><div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{Icon ? <Icon className="h-4 w-4" /> : <Info className="h-4 w-4" />}</div><div><h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>{description && <p className="mt-1 max-w-2xl text-sm leading-5 text-muted-foreground">{description}</p>}</div></div>;
}

export default function EstateListingWizard() {
  const copyText = useTranslations();

  const { orgId } = useActiveOrganizationId();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialUnitId = searchParams.get('unitId');
  const initialReference = searchParams.get('unitReference') || '';
  const draftStorageKey = orgId ? `propati:estate-listing-draft:${orgId}` : null;
  const [stepIndex, setStepIndex] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState(initialUnitId || '');
  const [query, setQuery] = useState(initialReference);
  const [buildingFilter, setBuildingFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loadingUnits, setLoadingUnits] = useState(true);
  const [loadingError, setLoadingError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [draftListingId, setDraftListingId] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [mediaFiles, setMediaFiles] = useState<MediaItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [coverIndex, setCoverIndex] = useState(0);
  const [mediaCategory, setMediaCategory] = useState('Other');
  const hydratedDraft = useRef(false);
  const lastHydratedUnit = useRef('');

  const selectedUnit = useMemo(() => units.find((unit) => unit.id === selectedUnitId) || null, [selectedUnitId, units]);
  const purpose = purposeDefinition(form.purpose);
  const approvedUnitImages = selectedUnit?.images?.filter((image) => image.publishApproved && image.category !== 'floor_plan') || [];
  const mediaCount = approvedUnitImages.length + mediaFiles.length;
  const activeStep = STEPS[stepIndex];
  const buildings = useMemo(() => Array.from(new Map(units.map((unit) => [unit.building?.id || unit.buildingName || '', unit.building?.name || unit.buildingName || 'Unknown building'])).entries()).filter(([id]) => id), [units]);
  const visibleUnits = useMemo(() => units.filter((unit) => (!buildingFilter || (unit.building?.id || unit.buildingName) === buildingFilter) && (!typeFilter || unit.type === typeFilter)), [buildingFilter, typeFilter, units]);

  const updateForm = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice('');
    setError('');
  }, []);

  useEffect(() => {
    if (!orgId || !draftStorageKey || hydratedDraft.current) return;
    hydratedDraft.current = true;
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as { form?: Partial<FormState>; selectedUnitId?: string; stepIndex?: number; draftListingId?: string };
      if (saved.form) setForm((current) => ({ ...current, ...saved.form }));
      if (saved.selectedUnitId) setSelectedUnitId(saved.selectedUnitId);
      if (typeof saved.stepIndex === 'number') setStepIndex(Math.min(Math.max(saved.stepIndex, 0), STEPS.length - 1));
      if (saved.draftListingId) setDraftListingId(saved.draftListingId);
      setNotice('Your saved draft was restored on this device.');
    } catch {
      window.localStorage.removeItem(draftStorageKey);
    }
  }, [draftStorageKey, orgId]);

  useEffect(() => {
    if (!draftStorageKey || !hydratedDraft.current) return;
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(draftStorageKey, JSON.stringify({ form, selectedUnitId, stepIndex, draftListingId }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftListingId, draftStorageKey, form, selectedUnitId, stepIndex]);

  const loadUnits = useCallback(async () => {
    if (!orgId) return;
    setLoadingUnits(true);
    setLoadingError('');
    try {
      const params = new URLSearchParams({ page: '1', limit: '100', eligibleForListing: 'true' });
      if (query.trim()) params.set('q', query.trim());
      const response = await fetch(`/api/orgs/${orgId}/units?${params.toString()}`, { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not load available inventory.');
      setUnits(payload.data || []);
      if (selectedUnitId && !(payload.data || []).some((unit: UnitRecord) => unit.id === selectedUnitId)) {
        setSelectedUnitId('');
      }
    } catch (reason) {
      setLoadingError(reason instanceof Error ? reason.message : 'Could not load available inventory.');
    } finally {
      setLoadingUnits(false);
    }
  }, [orgId, query, selectedUnitId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadUnits(); }, query ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [loadUnits, query]);

  useEffect(() => {
    if (!selectedUnit || lastHydratedUnit.current === selectedUnit.id) return;
    lastHydratedUnit.current = selectedUnit.id;
    setForm((current) => ({
      ...current,
      purpose: current.purpose || (selectedUnit.listingType === 'short_let' ? 'shortlet' : selectedUnit.listingType === 'commercial' ? 'commercial' : 'rent'),
      bedrooms: current.bedrooms || String(selectedUnit.bedrooms ?? ''),
      bathrooms: current.bathrooms || String(selectedUnit.bathrooms ?? ''),
      floorArea: current.floorArea || String(selectedUnit.sizeSqm ?? ''),
      askingRent: current.askingRent || String(selectedUnit.rent ?? ''),
      paymentFrequency: current.paymentFrequency === 'year' && selectedUnit.pricePeriod ? selectedUnit.pricePeriod : current.paymentFrequency,
      securityDeposit: current.securityDeposit || String(selectedUnit.cautionDeposit ?? ''),
      serviceCharge: current.serviceCharge || String(selectedUnit.serviceCharge ?? ''),
      bedsCount: current.bedsCount || String(selectedUnit.bedrooms || 1),
      nightlyRate: current.nightlyRate || (selectedUnit.pricePeriod === 'night' ? String(selectedUnit.rent ?? '') : ''),
    }));
  }, [selectedUnit]);

  const selectUnit = (unit: UnitRecord) => {
    setSelectedUnitId(unit.id);
    setError('');
    setNotice('');
  };

  const buildPayload = useCallback(() => {
    const selectedAmenities = form.selectedAmenities;
    const listingType = purposeDefinition(form.purpose).listingType;
    const price = form.purpose === 'shortlet' ? optionalNumber(form.nightlyRate) : optionalNumber(form.askingRent);
    const pricePeriod = form.purpose === 'shortlet' ? 'night' : form.paymentFrequency as 'month' | 'year' | 'total';
    return {
      unitId: selectedUnitId,
      title: form.title.trim(),
      description: form.description.trim(),
      listingType,
      price: price || 0,
      pricePeriod,
      cautionDeposit: optionalNumber(form.purpose === 'shortlet' ? form.shortletSecurityDeposit : form.securityDeposit),
      serviceCharge: optionalNumber(form.serviceCharge),
      agencyFee: optionalNumber(form.agencyFee),
      agreementFee: optionalNumber(form.agreementFee),
      bedrooms: optionalNumber(form.bedrooms),
      bathrooms: optionalNumber(form.bathrooms),
      toilets: optionalNumber(form.toilets),
      sizeSqm: optionalNumber(form.floorArea),
      floors: optionalNumber(form.floors),
      parkingSpaces: optionalNumber(form.parkingSpaces),
      furnished: form.furnishing === 'furnished',
      amenities: { selected: selectedAmenities, additionalFeatures: splitLines(form.additionalFeatures), inheritedFromBuilding: true },
      availableFrom: form.commencementDate || null,
      minimumStay: form.purpose === 'shortlet' ? optionalNumber(form.minimumStay) : optionalNumber(form.minimumDuration),
      guestsCount: form.purpose === 'shortlet' ? optionalNumber(form.guestCapacity) : undefined,
      bedsCount: form.purpose === 'shortlet' ? optionalNumber(form.bedsCount) : undefined,
      weekendPricing: form.purpose === 'shortlet' ? optionalNumber(form.weekendPricing) : undefined,
      highlights: splitLines(form.highlights),
      houseRules: {
        publicAddressVisibility: form.publicAddressVisibility,
        targetAudience: form.targetAudience,
        additionalFees: form.additionalFees,
        paymentConditions: form.paymentConditions,
        renewalConditions: form.renewalConditions,
        otherTerms: form.otherTerms,
        maximumDuration: form.maximumDuration,
        shortlet: form.purpose === 'shortlet' ? {
          weeklyRate: optionalNumber(form.weeklyRate),
          monthlyRate: optionalNumber(form.monthlyRate),
          cleaningFee: optionalNumber(form.cleaningFee),
          extraGuestCharge: optionalNumber(form.extraGuestCharge),
          extraServiceCharges: form.extraServiceCharges,
          maximumStay: optionalNumber(form.maximumStay),
          adults: optionalNumber(form.adults),
          children: optionalNumber(form.children),
          checkIn: form.checkIn,
          checkOut: form.checkOut,
          earlyCheckIn: form.earlyCheckIn,
          lateCheckout: form.lateCheckout,
          cancellationPolicy: form.cancellationPolicy,
          bookingMethod: form.bookingMethod,
          minimumNotice: optionalNumber(form.minimumNotice),
          advanceWindow: optionalNumber(form.advanceWindow),
        } : undefined,
      },
      safetyDisclosures: { condition: form.condition, nearbyLandmarks: form.nearbyLandmarks },
      kycCompliance: { documentsKeptPrivate: true, publicAddressVisibility: form.publicAddressVisibility },
    };
  }, [form, selectedUnitId]);

  const validateStep = (index: number) => {
    if (index === 0 && !selectedUnitId) return 'Select an eligible unit before continuing.';
    if (index === 1) {
      if (form.title.trim().length < 5) return 'Add a listing title of at least 5 characters.';
      if (form.description.trim().length > 5000) return 'Keep the public description under 5,000 characters.';
    }
    if (index === 2) {
      const price = form.purpose === 'shortlet' ? Number(form.nightlyRate) : Number(form.askingRent);
      if (!Number.isFinite(price) || price <= 0) return form.purpose === 'shortlet' ? 'Add a nightly rate before continuing.' : 'Add an asking price before continuing.';
      if (form.purpose === 'shortlet' && (!Number(form.guestCapacity) || Number(form.guestCapacity) < 1)) return 'Set the maximum guest capacity for this shortlet.';
    }
    return '';
  };

  const reviewIssues = useMemo(() => {
    const issues: string[] = [];
    if (!selectedUnitId) issues.push('Select an eligible unit.');
    if (form.title.trim().length < 5) issues.push('Add a descriptive property title.');
    if (form.description.trim().length < 30) issues.push('Add a public description of at least 30 characters.');
    if (!Number(form.purpose === 'shortlet' ? form.nightlyRate : form.askingRent)) issues.push('Enter a valid price.');
    if (form.purpose !== 'shortlet' && !['month', 'year', 'total'].includes(form.paymentFrequency)) issues.push('Set the rent payment period.');
    if (form.purpose === 'shortlet' && (!Number(form.guestCapacity) || !Number(form.bedsCount))) issues.push('Enter guest and bed capacity for the shortlet.');
    if (!mediaCount) issues.push('Add a listing photo or approve a unit photo for publication.');
    if (selectedUnit && (!selectedUnit.building?.streetAddress || !selectedUnit.building?.name)) issues.push('Complete the registered building details before publishing.');
    return issues;
  }, [form, mediaCount, selectedUnit, selectedUnitId]);

  const persistListing = async (submitForReview: boolean) => {
    if (!orgId) throw new Error('Choose an organisation before saving this listing.');
    const payload = buildPayload();
    if (!payload.unitId || payload.title.length < 5 || !payload.price) throw new Error('Select inventory, add a title and set a price before syncing this draft.');
    const response = await fetch(draftListingId ? `/api/orgs/${orgId}/inventory-listings` : `/api/orgs/${orgId}/inventory-listings`, {
      method: draftListingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draftListingId ? { ...payload, listingId: draftListingId, action: 'edit' } : payload),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Could not save this listing.');
    const listingId = draftListingId || body.id;
    setDraftListingId(listingId);

    for (const [index, item] of mediaFiles.entries()) {
      if (item.uploaded) continue;
      const data = new FormData();
      data.set('file', item.file);
      data.set('setCover', String(index === coverIndex));
      const upload = await fetch(`/api/listings/${listingId}/images`, { method: 'POST', body: data });
      if (!upload.ok) {
        const uploadBody = await upload.json().catch(() => ({}));
        throw new Error(uploadBody.error || `Could not upload ${item.file.name}.`);
      }
      item.uploaded = true;
    }
    setMediaFiles((current) => current.map((item) => ({ ...item })));

    if (submitForReview) {
      const verificationResponse = await fetch('/api/verification/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ listingId }) });
      if (!verificationResponse.ok && verificationResponse.status !== 409) {
        const verificationBody = await verificationResponse.json().catch(() => ({}));
        throw new Error(verificationBody.error || 'The listing was saved, but review could not be started.');
      }
      for (const item of documents) {
        if (item.uploaded) continue;
        const data = new FormData();
        data.set('file', item.file);
        data.set('listingId', listingId);
        data.set('documentType', item.type);
        const upload = await fetch('/api/verification/upload-document', { method: 'POST', body: data });
        if (!upload.ok) {
          const uploadBody = await upload.json().catch(() => ({}));
          throw new Error(uploadBody.error || `Could not upload ${item.file.name}.`);
        }
        item.uploaded = true;
      }
      setDocuments((current) => current.map((item) => ({ ...item })));
    }
    return listingId;
  };

  const saveDraft = async () => {
    setSaving(true);
    setError('');
    try {
      const listingId = await persistListing(false);
      if (draftStorageKey) window.localStorage.setItem(draftStorageKey, JSON.stringify({ form, selectedUnitId, stepIndex, draftListingId: listingId }));
      setNotice('Draft saved to your estate workspace.');
    } catch (reason) {
      setNotice('Draft saved on this device. Add a title, price and eligible unit to sync it to your estate workspace.');
      setError(reason instanceof Error ? reason.message : 'Could not sync this draft.');
    } finally {
      setSaving(false);
    }
  };

  const submitForReview = async () => {
    if (reviewIssues.length) {
      setError('Complete the highlighted review items before submitting.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await persistListing(true);
      if (draftStorageKey) window.localStorage.removeItem(draftStorageKey);
      window.dispatchEvent(new Event('estate-portfolio-changed'));
      router.push('/dashboard/estate-manager/portfolio?tab=listings');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not submit this listing for review.');
    } finally {
      setSaving(false);
    }
  };

  const next = () => {
    const issue = validateStep(stepIndex);
    if (issue) {
      setError(issue);
      return;
    }
    setError('');
    setStepIndex((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const back = () => {
    setError('');
    setStepIndex((current) => Math.max(current - 1, 0));
  };

  const handleMedia = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith('image/')).slice(0, 12 - mediaFiles.length);
    setMediaFiles((current) => [...current, ...files.map((file) => ({ file, url: URL.createObjectURL(file), category: mediaCategory, caption: '' }))]);
    event.target.value = '';
  };

  const handleDocuments = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).filter((file) => file.type === 'application/pdf' || file.type.startsWith('image/'));
    setDocuments((current) => [...current, ...files.map((file) => ({ file, type: 'ownership' }))]);
    event.target.value = '';
  };

  const markAmenity = (amenity: string) => updateForm('selectedAmenities', form.selectedAmenities.includes(amenity) ? form.selectedAmenities.filter((item) => item !== amenity) : [...form.selectedAmenities, amenity]);
  const unitImage = approvedUnitImages[0]?.url || selectedUnit?.building?.coverImageUrl || '';

  return <div className="mx-auto w-full max-w-[1440px] pb-32">
    <header className="border-b border-border pb-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">Create property listing</h1><p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">Configure your property, set commercial terms and prepare it for publication.</p></div><Link href="/dashboard/estate-manager/portfolio?tab=listings" className={secondaryButton}><ArrowLeft className="h-4 w-4" />{copyText('discovery.backToListings')}</Link></div>
    </header>

    <nav aria-label="Listing creation progress" className="mt-6 overflow-x-auto pb-1"><ol className="flex min-w-[680px] items-center">{STEPS.map((item, index) => { const done = index < stepIndex; const current = index === stepIndex; return <li key={item.id} className="flex flex-1 items-center last:flex-none"><button type="button" onClick={() => { if (index <= stepIndex) { setError(''); setStepIndex(index); } }} className={cn('group flex items-center gap-2 text-left text-sm', index <= stepIndex ? 'cursor-pointer' : 'cursor-default')} aria-current={current ? 'step' : undefined}><span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full border text-xs font-semibold transition', done ? 'border-primary bg-primary text-primary-foreground' : current ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground')}>{done ? <Check className="h-4 w-4" /> : index + 1}</span><span className={cn('hidden whitespace-nowrap sm:block', current ? 'font-semibold text-foreground' : done ? 'text-primary' : 'text-muted-foreground')}>{item.label}</span></button>{index < STEPS.length - 1 && <span className={cn('mx-3 h-px min-w-8 flex-1', done ? 'bg-primary' : 'bg-border')} />}</li>; })}</ol></nav>

    {(notice || error || loadingError) && <div className="mt-5 space-y-2">{notice && <div role="status" className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.06] px-3.5 py-3 text-sm text-primary"><Check className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}{(error || loadingError) && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/25 bg-red-500/[0.05] px-3.5 py-3 text-sm text-red-700 dark:text-red-300"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{error || loadingError}</div>}</div>}

    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <main className="min-w-0">
        {activeStep.id === 'inventory' && <section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={Building2} title="Select inventory and listing purpose" description="Choose a registered, eligible unit. Building, address and unit information will be inherited automatically." />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{PURPOSES.map((item) => <button type="button" key={item.value} onClick={() => updateForm('purpose', item.value)} className={cn('rounded-lg border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', form.purpose === item.value ? 'border-primary bg-primary/[0.06]' : 'border-border hover:border-primary/40 hover:bg-muted/40')} aria-pressed={form.purpose === item.value}><span className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-foreground">{item.label}</span><span className={cn('grid h-5 w-5 place-items-center rounded-full border', form.purpose === item.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>{form.purpose === item.value && <Check className="h-3 w-3" />}</span></span><span className="mt-1.5 block text-xs leading-5 text-muted-foreground">{item.description}</span></button>)}</div>
          <div className="mt-7 border-t border-border pt-6"><div className="flex flex-col gap-3 md:flex-row"><label className="relative min-w-0 flex-1"><span className="sr-only">Search estate, building, unit or reference</span><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><input className={`${inputClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search estate, building, unit or reference" /></label><label className="md:w-52"><span className="sr-only">Filter by building</span><select className={inputClass} value={buildingFilter} onChange={(event) => setBuildingFilter(event.target.value)}><option value="">All buildings</option>{buildings.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label><label className="md:w-44"><span className="sr-only">Filter by unit type</span><select className={inputClass} value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="">All unit types</option>{Array.from(new Set(units.map((unit) => unit.type))).map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}</select></label></div><div className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Only vacant units in operational buildings without an active listing are shown. Availability is checked again when you save.</div></div>
          <div className="mt-6">{loadingUnits ? <div className="grid gap-3 sm:grid-cols-2"><div className="h-32 animate-pulse rounded-lg bg-muted" /><div className="h-32 animate-pulse rounded-lg bg-muted" /></div> : visibleUnits.length ? <div className="grid gap-3 xl:grid-cols-2">{visibleUnits.map((unit) => { const image = unit.images?.[0]?.url || unit.building?.coverImageUrl || ''; const isSelected = unit.id === selectedUnitId; return <button key={unit.id} type="button" onClick={() => selectUnit(unit)} className={cn('flex gap-3 rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', isSelected ? 'border-primary bg-primary/[0.06]' : 'border-border hover:border-primary/40 hover:bg-muted/40')} aria-pressed={isSelected}><div className="h-20 w-24 shrink-0 overflow-hidden rounded-md bg-muted">{image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted-foreground"><Building2 className="h-5 w-5" /></div>}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><span className="truncate text-sm font-semibold text-foreground">{unit.building?.name || unit.buildingName || 'Unassigned building'}</span><span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full border', isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>{isSelected && <Check className="h-3 w-3" />}</span></div><p className="mt-1 text-xs text-muted-foreground">{copyText('common.unit')} {unit.unitNumber} · {unit.type.replaceAll('_', ' ')}</p><p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" />{unit.building?.reference || unit.buildingName || 'Location inherited from building'}</p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>{unit.bedrooms} bed</span><span>{unit.bathrooms} bath</span>{unit.sizeSqm && <span>{unit.sizeSqm} sqm</span>}<span className="font-medium text-foreground">{formatNaira(unit.rent)} / {unit.pricePeriod || 'year'}</span></div></div></button>; })}</div> : <div className="rounded-lg border border-dashed border-border px-5 py-10 text-center"><Building2 className="mx-auto h-7 w-7 text-muted-foreground" /><h3 className="mt-3 text-sm font-semibold text-foreground">No eligible inventory found</h3><p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">Register a building, add a vacant unit or clear a current listing before creating a new marketplace listing.</p><Link href="/dashboard/estate-manager/portfolio?tab=units" className={`${secondaryButton} mt-4`}>Review units</Link></div>}</div>
        </section>}

        {activeStep.id === 'details' && <section className="space-y-5"><section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={FileText} title={copyText('discovery.listingInformation')} description="Write the public-facing information that helps a property seeker understand the unit quickly." /><div className="grid gap-5 md:grid-cols-2"><Field label="Listing title" hint="Use the unit type, strongest feature and location. Example: Furnished 2-bedroom apartment near Ikeja GRA."><input className={inputClass} value={form.title} onChange={(event) => updateForm('title', event.target.value)} maxLength={180} placeholder="Add a clear public title" /></Field><Field label="Property condition"><select className={inputClass} value={form.condition} onChange={(event) => updateForm('condition', event.target.value)}><option value="new">{copyText('account.new')}</option><option value="good">Good condition</option><option value="needs_attention">{copyText('common.needsAttention')}</option><option value="renovation">Under renovation</option></select></Field></div><Field className="mt-5" label="Public description" hint={`${form.description.length}/5,000 characters. A minimum of 30 characters is required before review.`}><textarea className={textareaClass} value={form.description} onChange={(event) => updateForm('description', event.target.value)} maxLength={5000} placeholder="Describe the layout, natural light, access, setting and what makes this property useful." /></Field><div className="mt-5 grid gap-5 md:grid-cols-3"><Field label={copyText('common.furnishing')}><select className={inputClass} value={form.furnishing} onChange={(event) => updateForm('furnishing', event.target.value)}><option value="unfurnished">{copyText('discovery.unfurnished')}</option><option value="part_furnished">Part-furnished</option><option value="furnished">{copyText('common.furnished')}</option></select></Field><Field label="Target audience" hint={copyText('common.optional')}><input className={inputClass} value={form.targetAudience} onChange={(event) => updateForm('targetAudience', event.target.value)} placeholder="Families, professionals..." /></Field><Field label="Highlights" hint="One per line or comma-separated"><input className={inputClass} value={form.highlights} onChange={(event) => updateForm('highlights', event.target.value)} placeholder="Balcony, quiet street..." /></Field></div></section>
          <section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={Building2} title="Property specifications" description="These values start from the registered unit and can be corrected for this listing where the listing model supports it." /><div className="grid grid-cols-2 gap-4 md:grid-cols-5"><Field label={copyText('common.bedrooms')}><input className={inputClass} type="number" min="0" value={form.bedrooms} onChange={(event) => updateForm('bedrooms', event.target.value)} /></Field><Field label={copyText('common.bathrooms')}><input className={inputClass} type="number" min="0" value={form.bathrooms} onChange={(event) => updateForm('bathrooms', event.target.value)} /></Field><Field label={copyText('discovery.toilets')}><input className={inputClass} type="number" min="0" value={form.toilets} onChange={(event) => updateForm('toilets', event.target.value)} /></Field><Field label={copyText('discovery.floorArea')} hint="sqm"><input className={inputClass} type="number" min="0" value={form.floorArea} onChange={(event) => updateForm('floorArea', event.target.value)} /></Field><Field label={copyText('operations.parkingSpaces')}><input className={inputClass} type="number" min="0" value={form.parkingSpaces} onChange={(event) => updateForm('parkingSpaces', event.target.value)} /></Field></div><Field className="mt-5" label="Additional features" hint="One per line or comma-separated"><textarea className={`${textareaClass} min-h-20`} value={form.additionalFeatures} onChange={(event) => updateForm('additionalFeatures', event.target.value)} placeholder="Private entrance, fitted kitchen, generator schedule..." /></Field></section>
          <section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading title={copyText('common.amenities')} description="Building amenities are inherited into the listing. Select the features that should be highlighted publicly." /><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{AMENITY_GROUPS.map((group) => <fieldset key={group.label}><legend className="text-sm font-semibold text-foreground">{group.label}</legend><div className="mt-2 space-y-2">{group.items.map((amenity) => <label key={amenity} className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={form.selectedAmenities.includes(amenity)} onChange={() => markAmenity(amenity)} className="h-4 w-4 rounded border-border text-primary focus:ring-primary" />{amenity}</label>)}</div></fieldset>)}</div></section>
          <section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={MapPin} title="Location and public address" description="The registered building address remains the source of truth. Choose how much of it appears on the public listing." /><div className="grid gap-5 md:grid-cols-2"><Field label="Nearby landmarks" hint={copyText('common.optional')}><textarea className={`${textareaClass} min-h-20`} value={form.nearbyLandmarks} onChange={(event) => updateForm('nearbyLandmarks', event.target.value)} placeholder="Near Allen Avenue, close to the expressway..." /></Field><Field label="Public address visibility"><select className={inputClass} value={form.publicAddressVisibility} onChange={(event) => updateForm('publicAddressVisibility', event.target.value)}><option value="full">Show registered street address</option><option value="neighbourhood">Show neighbourhood and city only</option><option value="private">Keep exact address private</option></select></Field></div><div className="mt-4 flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs leading-5 text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0" />No second address record is created. The public visibility setting is saved as listing metadata while the registered building address remains authoritative.</div></section></section>}

        {activeStep.id === 'pricing' && <section className="space-y-5"><section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={CalendarDays} title={purpose.label} description={purpose.description} />{form.purpose !== 'shortlet' ? <><div className="grid gap-5 md:grid-cols-[1.3fr_1fr_1fr]"><Field label={form.purpose === 'sale' ? copyText('workflow.asking') : 'Asking rent'}><div className="relative"><span className="pointer-events-none absolute left-3 top-3 text-sm text-muted-foreground">₦</span><input className={`${inputClass} pl-8`} type="number" min="1" step="0.01" value={form.askingRent} onChange={(event) => updateForm('askingRent', event.target.value)} placeholder="0" /></div></Field><Field label={copyText('operations.currency')}><select className={inputClass} value={form.currency} onChange={(event) => updateForm('currency', event.target.value)}><option value="NGN">NGN · Nigerian naira</option></select></Field><Field label={copyText('operations.paymentFrequency')}><select className={inputClass} value={form.paymentFrequency} onChange={(event) => updateForm('paymentFrequency', event.target.value)}><option value="year">Annual</option><option value="month">{copyText('common.monthly')}</option><option value="total">Total contract</option></select></Field></div><div className="mt-6 grid gap-5 md:grid-cols-3"><Field label={copyText('workflow.deposit')}><input className={inputClass} type="number" min="0" value={form.securityDeposit} onChange={(event) => updateForm('securityDeposit', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label={copyText('workflow.agency')}><input className={inputClass} type="number" min="0" value={form.agencyFee} onChange={(event) => updateForm('agencyFee', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label={copyText('common.serviceCharge')}><input className={inputClass} type="number" min="0" value={form.serviceCharge} onChange={(event) => updateForm('serviceCharge', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label={copyText('workflow.agreement')}><input className={inputClass} type="number" min="0" value={form.agreementFee} onChange={(event) => updateForm('agreementFee', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label="Additional fees" hint="Describe what the fee covers"><input className={inputClass} value={form.additionalFees} onChange={(event) => updateForm('additionalFees', event.target.value)} placeholder="Estate levy, utility contribution..." /></Field><Field label="Lease commencement"><input className={inputClass} type="date" value={form.commencementDate} onChange={(event) => updateForm('commencementDate', event.target.value)} /></Field></div><div className="mt-6 grid gap-5 md:grid-cols-2"><Field label="Minimum lease duration" hint="Months for monthly terms, years for annual terms"><input className={inputClass} type="number" min="1" value={form.minimumDuration} onChange={(event) => updateForm('minimumDuration', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label="Maximum lease duration"><input className={inputClass} type="number" min="1" value={form.maximumDuration} onChange={(event) => updateForm('maximumDuration', event.target.value)} placeholder={copyText('common.optional')} /></Field></div></> : <><div className="grid gap-5 md:grid-cols-3"><Field label="Nightly rate"><div className="relative"><span className="pointer-events-none absolute left-3 top-3 text-sm text-muted-foreground">₦</span><input className={`${inputClass} pl-8`} type="number" min="1" step="0.01" value={form.nightlyRate} onChange={(event) => updateForm('nightlyRate', event.target.value)} /></div></Field><Field label="Weekly rate"><input className={inputClass} type="number" min="0" value={form.weeklyRate} onChange={(event) => updateForm('weeklyRate', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label="Monthly rate"><input className={inputClass} type="number" min="0" value={form.monthlyRate} onChange={(event) => updateForm('monthlyRate', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label="Weekend pricing"><input className={inputClass} type="number" min="0" value={form.weekendPricing} onChange={(event) => updateForm('weekendPricing', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label="Cleaning fee"><input className={inputClass} type="number" min="0" value={form.cleaningFee} onChange={(event) => updateForm('cleaningFee', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label={copyText('workflow.deposit')}><input className={inputClass} type="number" min="0" value={form.shortletSecurityDeposit} onChange={(event) => updateForm('shortletSecurityDeposit', event.target.value)} placeholder={copyText('common.optional')} /></Field></div><div className="mt-6 grid gap-5 md:grid-cols-4"><Field label="Extra guest charge"><input className={inputClass} type="number" min="0" value={form.extraGuestCharge} onChange={(event) => updateForm('extraGuestCharge', event.target.value)} placeholder={copyText('common.optional')} /></Field><Field label="Guest capacity"><input className={inputClass} type="number" min="1" value={form.guestCapacity} onChange={(event) => updateForm('guestCapacity', event.target.value)} /></Field><Field label="Adults"><input className={inputClass} type="number" min="1" value={form.adults} onChange={(event) => updateForm('adults', event.target.value)} /></Field><Field label={copyText('operations.children')}><input className={inputClass} type="number" min="0" value={form.children} onChange={(event) => updateForm('children', event.target.value)} /></Field><Field label={copyText('common.beds')}><input className={inputClass} type="number" min="1" value={form.bedsCount} onChange={(event) => updateForm('bedsCount', event.target.value)} /></Field><Field label="Minimum stay"><input className={inputClass} type="number" min="1" value={form.minimumStay} onChange={(event) => updateForm('minimumStay', event.target.value)} /></Field><Field label="Maximum stay"><input className={inputClass} type="number" min="1" value={form.maximumStay} onChange={(event) => updateForm('maximumStay', event.target.value)} placeholder={copyText('common.optional')} /></Field></div></>}</section>
          <section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading title={form.purpose === 'shortlet' ? 'Booking configuration' : 'Commercial terms'} description="Keep the terms clear so the next person can act without calling back for basic information." />{form.purpose === 'shortlet' ? <div className="grid gap-5 md:grid-cols-2"><Field label="Check-in time"><input className={inputClass} type="time" value={form.checkIn} onChange={(event) => updateForm('checkIn', event.target.value)} /></Field><Field label="Check-out time"><input className={inputClass} type="time" value={form.checkOut} onChange={(event) => updateForm('checkOut', event.target.value)} /></Field><Field label="Early check-in policy"><input className={inputClass} value={form.earlyCheckIn} onChange={(event) => updateForm('earlyCheckIn', event.target.value)} /></Field><Field label="Late checkout policy"><input className={inputClass} value={form.lateCheckout} onChange={(event) => updateForm('lateCheckout', event.target.value)} /></Field><Field label="Cancellation policy"><select className={inputClass} value={form.cancellationPolicy} onChange={(event) => updateForm('cancellationPolicy', event.target.value)}><option value="flexible">Flexible</option><option value="moderate">Moderate</option><option value="strict">Strict</option></select></Field><Field label="Booking confirmation"><select className={inputClass} value={form.bookingMethod} onChange={(event) => updateForm('bookingMethod', event.target.value)}><option value="request">Booking request</option><option value="instant">Instant booking, if enabled</option></select></Field><Field label="Minimum booking notice" hint="Days"><input className={inputClass} type="number" min="0" value={form.minimumNotice} onChange={(event) => updateForm('minimumNotice', event.target.value)} /></Field><Field label="Advance booking window" hint="Days"><input className={inputClass} type="number" min="1" value={form.advanceWindow} onChange={(event) => updateForm('advanceWindow', event.target.value)} /></Field></div> : <div className="grid gap-5 md:grid-cols-2"><Field label="Rent negotiation"><select className={inputClass} value={form.negotiation} onChange={(event) => updateForm('negotiation', event.target.value)}><option value="allowed">Open to negotiation</option><option value="fixed">Price is fixed</option></select></Field><Field label="Payment conditions"><textarea className={`${textareaClass} min-h-20`} value={form.paymentConditions} onChange={(event) => updateForm('paymentConditions', event.target.value)} placeholder="Payment schedule, accepted channels..." /></Field><Field label="Renewal conditions"><textarea className={`${textareaClass} min-h-20`} value={form.renewalConditions} onChange={(event) => updateForm('renewalConditions', event.target.value)} placeholder="Renewal notice and review terms..." /></Field><Field label="Other tenancy terms"><textarea className={`${textareaClass} min-h-20`} value={form.otherTerms} onChange={(event) => updateForm('otherTerms', event.target.value)} placeholder="Any other condition a prospective tenant should know." /></Field></div>}</section><div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.04] p-3 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Shortlet calendars, reservations and maintenance blocks remain connected to the existing Shortlet Operations module after this listing is created.</div></section>}

        {activeStep.id === 'media' && <section className="space-y-5"><section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={ImagePlus} title="Property photography" description="Only approved unit photos are inherited. Add listing-specific images, choose a cover and keep the sequence useful to a viewer." /><div className="flex flex-wrap items-end gap-3"><Field label={copyText('common.category')} className="min-w-48"><select className={inputClass} value={mediaCategory} onChange={(event) => setMediaCategory(event.target.value)}><option>Exterior</option><option>Living room</option><option>Bedroom</option><option>Bathroom</option><option>Kitchen</option><option>Facilities</option><option>Surrounding environment</option><option>Other</option></select></Field><label className={cn(primaryButton, 'cursor-pointer')}><Upload className="h-4 w-4" />{copyText('workflow.addPhotos')}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleMedia} /></label><span className="text-xs text-muted-foreground">Up to 12 images per session. JPG, PNG or WebP.</span></div><div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{approvedUnitImages.map((image, index) => <div key={image.id} className="overflow-hidden rounded-lg border border-border bg-background"><div className="relative aspect-[4/3] bg-muted"><img src={image.url} alt={`Registered unit photo ${index + 1}`} className="h-full w-full object-cover" />{image.isCover && <span className="absolute left-2 top-2 rounded bg-foreground/80 px-2 py-1 text-[11px] font-medium text-background">Registered cover</span>}</div><div className="px-3 py-2 text-xs text-muted-foreground">Approved unit photo</div></div>)}{!approvedUnitImages.length && unitImage && <div className="overflow-hidden rounded-lg border border-border bg-background"><div className="relative aspect-[4/3] bg-muted"><img src={unitImage} alt="Building reference photo" className="h-full w-full object-cover" /></div><div className="px-3 py-2 text-xs text-muted-foreground">Inherited building cover</div></div>}{mediaFiles.map((item, index) => <div key={`${item.file.name}-${index}`} className="overflow-hidden rounded-lg border border-border bg-background"><div className="relative aspect-[4/3] bg-muted"><img src={item.url} alt={item.caption || `${item.category} property photo`} className="h-full w-full object-cover" /><button type="button" onClick={() => setMediaFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-foreground/80 text-background" aria-label={copyText('workflow.remove', { value: item.file.name })}><X className="h-4 w-4" /></button>{index === coverIndex && <span className="absolute left-2 top-2 rounded bg-primary px-2 py-1 text-[11px] font-medium text-primary-foreground">Cover</span>}</div><div className="space-y-2 p-3"><select className="h-8 w-full rounded border border-border bg-background px-2 text-xs" value={item.category} onChange={(event) => setMediaFiles((current) => current.map((entry, itemIndex) => itemIndex === index ? { ...entry, category: event.target.value } : entry))}><option>Exterior</option><option>Living room</option><option>Bedroom</option><option>Bathroom</option><option>Kitchen</option><option>Facilities</option><option>Surrounding environment</option><option>Other</option></select><input className="h-8 w-full rounded border border-border bg-background px-2 text-xs" value={item.caption} onChange={(event) => setMediaFiles((current) => current.map((entry, itemIndex) => itemIndex === index ? { ...entry, caption: event.target.value } : entry))} placeholder="Optional caption" /><button type="button" onClick={() => setCoverIndex(index)} className="text-xs font-medium text-primary">Use as cover</button></div></div>)}</div>{!mediaCount && <div className="mt-5 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/[0.05] p-4 text-sm text-amber-800 dark:text-amber-200">Add at least one clear property photo before review. Photos are stored against the listing, not exposed as internal documents.</div>}</section>
          <section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading icon={FileText} title={copyText('workflow.supporting')} description="Ownership and verification documents are kept in the existing private verification workflow and are never public by default." /><label className={cn(secondaryButton, 'cursor-pointer')}><Upload className="h-4 w-4" />Add documents<input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple onChange={handleDocuments} /></label>{documents.length ? <div className="mt-4 space-y-2">{documents.map((item, index) => <div key={`${item.file.name}-${index}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2.5"><FileText className="h-4 w-4 text-muted-foreground" /><span className="min-w-0 flex-1 truncate text-sm text-foreground">{item.file.name}</span><select className="h-8 rounded border border-border bg-background px-2 text-xs" value={item.type} onChange={(event) => setDocuments((current) => current.map((entry, itemIndex) => itemIndex === index ? { ...entry, type: event.target.value } : entry))}><option value="ownership">Ownership</option><option value="utility">Utility</option><option value="cac">CAC / company</option><option value="professional">Professional</option><option value="other">{copyText('common.other')}</option></select><button type="button" onClick={() => setDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="text-muted-foreground hover:text-foreground" aria-label={copyText('workflow.remove', { value: item.file.name })}><X className="h-4 w-4" /></button></div>)}</div> : <p className="mt-4 text-sm text-muted-foreground">No new documents selected. Existing verification records remain available to authorised reviewers.</p>}<div className="mt-4 flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Document uploads begin when you submit for review, so saving a draft does not accidentally expose or start a verification request.</div></section></section>}

        {activeStep.id === 'review' && <section className="space-y-5"><section className="rounded-xl border border-border bg-card p-5 sm:p-7"><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><SectionHeading icon={ShieldCheck} title="Review and validation" description="Resolve the checks below before handing the listing to the existing verification workflow." /><button type="button" className={secondaryButton} onClick={() => setShowPreview(true)}><Info className="h-4 w-4" />Preview listing</button></div><div className="grid gap-3 sm:grid-cols-2">{[{label: 'Inventory eligibility', ok: !!selectedUnit}, {label: 'Listing information', ok: form.title.trim().length >= 5 && form.description.trim().length >= 30}, {label: 'Pricing and terms', ok: Number(form.purpose === 'shortlet' ? form.nightlyRate : form.askingRent) > 0}, {label: 'Media', ok: mediaCount > 0}, {label: 'Purpose-specific requirements', ok: form.purpose !== 'shortlet' || (!!Number(form.guestCapacity) && !!Number(form.bedsCount))}, {label: 'Verification documents', ok: documents.length > 0}].map((item) => <div key={item.label} className={cn('flex items-center gap-3 rounded-lg border px-3.5 py-3', item.ok ? 'border-primary/20 bg-primary/[0.04]' : 'border-amber-500/30 bg-amber-500/[0.04]')}><span className={cn('grid h-6 w-6 place-items-center rounded-full', item.ok ? 'bg-primary text-primary-foreground' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300')}>{item.ok ? <Check className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}</span><span className="text-sm text-foreground">{item.label}</span><span className="ml-auto text-xs text-muted-foreground">{item.ok ? 'Ready' : copyText('common.needsAttention')}</span></div>)}</div>{reviewIssues.length ? <div className="mt-5 rounded-lg border border-red-500/25 bg-red-500/[0.04] p-4"><p className="text-sm font-semibold text-red-800 dark:text-red-200">Before you submit</p><ul className="mt-2 space-y-1 text-sm leading-6 text-red-700 dark:text-red-300">{reviewIssues.map((issue) => <li key={issue}>• {issue}</li>)}</ul></div> : <div className="mt-5 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.04] p-4 text-sm leading-6 text-primary"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />The listing is ready to save and start the existing verification review. It will not be published automatically.</div>}</section><section className="rounded-xl border border-border bg-card p-5 sm:p-7"><SectionHeading title="Submission route" description="Submitting starts verification and preserves the listing as pending review. An administrator must approve it before publication." /><div className="grid gap-3 md:grid-cols-3"><div className="rounded-lg border border-border p-4"><p className="text-sm font-semibold text-foreground">Save as draft</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Keep working later. Drafts are not public.</p></div><div className="rounded-lg border border-primary/30 bg-primary/[0.04] p-4"><p className="text-sm font-semibold text-foreground">{copyText('workspace.submitForReview')}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Start verification and route the listing to the review queue.</p></div><div className="rounded-lg border border-border p-4"><p className="text-sm font-semibold text-foreground">{copyText('workspace.publish')}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Publication remains a separate authorised action after approval.</p></div></div></section></section>}
      </main>

      <aside className="hidden space-y-4 lg:block"><SummaryPanel selectedUnit={selectedUnit} form={form} purpose={purpose} mediaCount={mediaCount} reviewIssues={reviewIssues} /></aside>
    </div>

    <details className="mt-5 rounded-xl border border-border bg-card lg:hidden"><summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-foreground"><span>Listing summary</span><ChevronDown className="h-4 w-4 text-muted-foreground" /></summary><div className="border-t border-border p-4"><SummaryPanel selectedUnit={selectedUnit} form={form} purpose={purpose} mediaCount={mediaCount} reviewIssues={reviewIssues} compact /></div></details>

    <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6"><div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3"><div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex"><span className="font-medium text-foreground">{activeStep.label}</span><span>·</span><span>{copyText('common.step')} {stepIndex + 1} of {STEPS.length}</span></div><div className="ml-auto flex items-center gap-2"><button type="button" className={secondaryButton} onClick={saveDraft} disabled={saving}><Save className="h-4 w-4" />{saving ? copyText('common.saving') : copyText('common.saveDraft')}</button>{stepIndex > 0 && <button type="button" className={secondaryButton} onClick={back} disabled={saving}><ArrowLeft className="h-4 w-4" />{copyText('common.previous')}</button>}{stepIndex < STEPS.length - 1 ? <button type="button" className={primaryButton} onClick={next}>{copyText('common.continue')}<ArrowRight className="h-4 w-4" /></button> : <><button type="button" className={secondaryButton} onClick={() => setShowPreview(true)} disabled={saving}>{copyText('operations.preview')}</button><button type="button" className={primaryButton} onClick={submitForReview} disabled={saving || !!reviewIssues.length}>{saving ? copyText('common.submitting') : copyText('workspace.submitForReview')}<ArrowRight className="h-4 w-4" /></button></>}</div></div></footer>

    {showPreview && <div className="fixed inset-0 z-40 overflow-y-auto bg-foreground/40 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Public listing preview"><div className="mx-auto max-w-4xl rounded-xl border border-border bg-background shadow-xl"><div className="flex items-center justify-between border-b border-border px-5 py-4"><div><p className="text-xs font-medium text-muted-foreground">Public listing preview</p><h2 className="mt-1 text-lg font-semibold text-foreground">{form.title || 'Untitled property'}</h2></div><button type="button" className={secondaryButton} onClick={() => setShowPreview(false)}><X className="h-4 w-4" />{copyText('common.close')}</button></div><div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[1.1fr_1fr]"><div>{unitImage || mediaFiles[0]?.url ? <img src={unitImage || mediaFiles[0]?.url} alt="Listing cover preview" className="aspect-[4/3] w-full rounded-lg object-cover" /> : <div className="grid aspect-[4/3] place-items-center rounded-lg bg-muted text-sm text-muted-foreground">No cover image yet</div>}<div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground"><span className="rounded bg-muted px-2 py-1">{purpose.label}</span><span className="rounded bg-muted px-2 py-1">{selectedUnit?.building?.name || 'Building not selected'}</span><span className="rounded bg-muted px-2 py-1">{selectedUnit ? `Unit ${selectedUnit.unitNumber}` : 'Unit not selected'}</span></div></div><div><p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{selectedUnit?.building?.name || 'Registered location'}{selectedUnit?.building?.city ? `, ${selectedUnit.building.city}` : ''}</p><p className="mt-5 text-2xl font-semibold tracking-tight text-foreground">{formatNaira(form.purpose === 'shortlet' ? form.nightlyRate : form.askingRent)} <span className="text-sm font-normal text-muted-foreground">/ {form.purpose === 'shortlet' ? 'night' : form.paymentFrequency}</span></p><p className="mt-5 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{form.description || 'Add a public description to see it here.'}</p><div className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4 text-sm"><div><span className="block text-xs text-muted-foreground">{copyText('common.bedrooms')}</span><span className="font-medium text-foreground">{form.bedrooms || '—'}</span></div><div><span className="block text-xs text-muted-foreground">{copyText('common.bathrooms')}</span><span className="font-medium text-foreground">{form.bathrooms || '—'}</span></div><div><span className="block text-xs text-muted-foreground">{copyText('common.area')}</span><span className="font-medium text-foreground">{form.floorArea ? `${form.floorArea} sqm` : '—'}</span></div></div></div></div></div></div>}
  </div>;
}

function SummaryPanel({ selectedUnit, form, purpose, mediaCount, reviewIssues, compact = false }: { selectedUnit: UnitRecord | null; form: FormState; purpose: { label: string }; mediaCount: number; reviewIssues: string[]; compact?: boolean }) {
  const copyText = useTranslations();

  const image = selectedUnit?.images?.[0]?.url || selectedUnit?.building?.coverImageUrl || '';
  const complete = Math.max(0, 5 - reviewIssues.length);
  return <div className={cn('space-y-4', compact && 'grid gap-4 space-y-0 sm:grid-cols-2')}><section className="overflow-hidden rounded-xl border border-border bg-card"><div className="relative aspect-[16/8] bg-muted">{image ? <img src={image} alt={copyText('operations.selectedProperty')} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted-foreground"><Building2 className="h-7 w-7" /></div>}<span className="absolute left-3 top-3 rounded bg-background/90 px-2 py-1 text-[11px] font-medium text-foreground">{purpose.label}</span></div><div className="p-4"><p className="text-xs text-muted-foreground">{copyText('operations.selectedProperty')}</p><h2 className="mt-1 text-sm font-semibold text-foreground">{selectedUnit?.building?.name || 'No unit selected'}</h2><p className="mt-1 text-sm text-muted-foreground">{selectedUnit ? `Unit ${selectedUnit.unitNumber} · ${selectedUnit.type.replaceAll('_', ' ')}` : 'Choose an eligible unit to continue.'}</p>{selectedUnit && <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs"><div><span className="block text-muted-foreground">{copyText('common.beds')}</span><span className="mt-1 block font-semibold text-foreground">{selectedUnit.bedrooms}</span></div><div><span className="block text-muted-foreground">{copyText('discovery.baths')}</span><span className="mt-1 block font-semibold text-foreground">{selectedUnit.bathrooms}</span></div><div><span className="block text-muted-foreground">{copyText('common.area')}</span><span className="mt-1 block font-semibold text-foreground">{selectedUnit.sizeSqm ? `${selectedUnit.sizeSqm}m²` : copyText('common.notSet')}</span></div></div>}</div></section><section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Listing completeness</h2><span className="text-xs font-semibold text-primary">{complete}/5 checks</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(complete / 5) * 100}%` }} /></div><div className="mt-4 space-y-2 text-xs text-muted-foreground"><div className="flex items-center justify-between"><span>{copyText('operations.purpose')}</span><span className="font-medium text-foreground">{purpose.label}</span></div><div className="flex items-center justify-between"><span>{copyText('workflow.photos')}</span><span className="font-medium text-foreground">{mediaCount}</span></div><div className="flex items-center justify-between"><span>{copyText('common.price')}</span><span className="font-medium text-foreground">{formatNaira(form.purpose === 'shortlet' ? form.nightlyRate : form.askingRent)}</span></div></div></section>{reviewIssues.length > 0 ? <section className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-4"><div className="flex items-start gap-2"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" /><div><h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">{copyText('common.needsAttention')}</h2><p className="mt-1 text-xs leading-5 text-amber-800 dark:text-amber-300">{reviewIssues[0]}{reviewIssues.length > 1 ? ` +${reviewIssues.length - 1} more` : ''}</p></div></div></section> : <section className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4"><div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><h2 className="text-sm font-semibold text-foreground">Ready for review</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Your listing can enter the verification queue when you submit.</p></div></div></section>}</div>;
}
