'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  FileCheck2,
  FileText,
  Home,
  Loader2,
  LockKeyhole,
  Save,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  AGREEMENT_CATEGORIES,
  AGREEMENT_TYPES,
  type AgreementCategoryId,
  type AgreementDetailField,
  type AgreementTypeDefinition,
} from '@/lib/agreements/catalog';
import { cn } from '@/lib/utils';

type ListingType = 'rent' | 'sale' | 'short_let' | 'share' | 'commercial';
type AgreementBaseType = 'rental' | 'sale' | 'short_let' | 'share';

export type EstateAgreementOptions = {
  listings: Array<{
    id: string;
    title: string;
    address: string;
    area: string;
    city: string | null;
    state: string;
    listingType: ListingType;
    propertyType: string | null;
    price: number;
    pricePeriod: string | null;
    cautionDeposit: number | null;
    serviceCharge: number | null;
    bedrooms: number | null;
    bathrooms: number | null;
    sizeSqm: number | null;
    coverImage: string | null;
    organization: { id: string; name: string };
    owner: {
      id: string;
      fullName: string;
      email: string;
      phone: string | null;
      idVerified: boolean;
      emailVerified: boolean;
      phoneVerified: boolean;
    };
    unit: {
      id: string;
      unitNumber: string;
      unitCategory: string;
      occupancy: string;
      occupancyState: string;
      status: string;
      building: {
        id: string;
        name: string;
        reference: string;
        operationalStatus: string;
        isArchived: boolean;
        coverImageUrl: string | null;
      } | null;
      maintenanceBlocked: boolean;
    } | null;
    activeAgreements: Array<{
      id: string;
      status: string;
      type: string;
      startDate: string | null;
      endDate: string | null;
    }>;
    bookings: Array<{
      id: string;
      checkIn: string;
      checkOut: string;
      nights: number;
      totalPrice: number;
      status: string;
      paymentStatus: string;
      adults: number;
      children: number;
      guestId: string;
      guestName: string | null;
      guestEmail: string | null;
    }>;
  }>;
  tenants: Array<{
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    idVerified: boolean;
    ninVerified: boolean;
    emailVerified: boolean;
    phoneVerified: boolean;
    addressLine1: string | null;
    city: string | null;
  }>;
  templates: Array<{
    id: string;
    name: string;
    version: number;
    propertyType: string | null;
    tenancyType: string | null;
    language: string;
    effectiveDate: string | null;
    expiryDate: string | null;
    countryId: string;
    jurisdiction: { id: string; name: string; level: string } | null;
    mandatoryClauseCount: number;
  }>;
  initialListingId: string | null;
  initialAgreementTypeId: string | null;
};

type FormState = {
  creationMethod: 'template' | 'upload';
  agreementTypeId: string;
  category: AgreementCategoryId;
  classification: 'contractual' | 'transaction' | 'supporting';
  type: AgreementBaseType;
  templateId: string;
  listingId: string;
  tenantId: string;
  bookingId: string;
  startDate: string;
  endDate: string;
  rentAmount: string;
  rentPeriod: 'monthly' | 'quarterly' | 'annually' | 'weekly' | 'nightly';
  cautionDeposit: string;
  serviceCharge: string;
  noticePeriodDays: string;
  jurisdictionState: string;
  signatureMode: 'parallel' | 'sequential';
  guarantorName: string;
  guarantorEmail: string;
  guarantorRole: string;
  clauses: Record<string, string>;
  details: Record<string, string>;
};

type UploadedDocument = {
  id: string;
  name: string;
  url: string;
  mimeType: string | null;
  sizeBytes: number | null;
  version: number;
};

type ExtractionResult = {
  mode: 'text' | 'ocr' | 'manual' | 'fallback';
  fields: Record<string, string>;
  confidence: Record<string, number>;
  warnings: string[];
  providerMessage?: string;
};

const STORAGE_KEY = 'propati:estate-manager:new-agreement';

const STEPS = [
  { label: 'Type and source', note: 'Choose a template or upload' },
  { label: 'Property and parties', note: 'Link the managed records' },
  { label: 'Financial terms', note: 'Set dates and obligations' },
  { label: 'Clauses', note: 'Confirm responsibilities' },
  { label: 'Review and documents', note: 'Check the draft record' },
  { label: 'Execution', note: 'Set the approval route' },
] as const;

const FEATURED_TYPE_IDS = new Set([
  'tenancy_agreement',
  'residential_lease',
  'shortlet_booking',
  'shortlet_accommodation',
  'property_management',
]);

const CLAUSE_GROUPS = [
  { id: 'propertyUse', label: 'Property use', placeholder: 'Permitted use, occupancy limits and subletting conditions.' },
  { id: 'financialObligations', label: 'Financial obligations', placeholder: 'Payment timing, deposits, additional charges and default handling.' },
  { id: 'maintenance', label: 'Maintenance and repairs', placeholder: 'Responsibilities for the tenant, owner and estate manager.' },
  { id: 'utilities', label: 'Utilities and services', placeholder: 'Electricity, water, waste collection and shared services.' },
  { id: 'accessAndInspection', label: 'Access and inspection', placeholder: 'Inspection access, emergencies, keys and notice requirements.' },
  { id: 'terminationAndRenewal', label: 'Termination and renewal', placeholder: 'Expiry, renewal, surrender, handover and reconciliation.' },
] as const;

const EMPTY_FORM: FormState = {
  creationMethod: 'template',
  agreementTypeId: 'tenancy_agreement',
  category: 'tenancy',
  classification: 'contractual',
  type: 'rental',
  templateId: '',
  listingId: '',
  tenantId: '',
  bookingId: '',
  startDate: '',
  endDate: '',
  rentAmount: '',
  rentPeriod: 'annually',
  cautionDeposit: '',
  serviceCharge: '',
  noticePeriodDays: '30',
  jurisdictionState: '',
  signatureMode: 'parallel',
  guarantorName: '',
  guarantorEmail: '',
  guarantorRole: 'Guarantor',
  clauses: {},
  details: {},
};

function money(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);
  return amount > 0 ? `₦${amount.toLocaleString('en-NG')}` : 'Not set';
}

function dateLabel(value: string | null | undefined) {
  if (!value) return 'Not set';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? 'Not set'
    : date.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
}

function toIso(value: string) {
  return value ? new Date(`${value}T12:00:00`).toISOString() : '';
}

function dateInput(value: string | null | undefined) {
  return value ? value.slice(0, 10) : '';
}

function fieldUsesCoreValue(fieldId: string) {
  return new Set([
    'rentAmount',
    'securityDeposit',
    'serviceCharge',
    'commencementDate',
    'expirationDate',
    'noticePeriodDays',
    'bookingReference',
  ]).has(fieldId);
}

function typeFieldValue(field: AgreementDetailField, form: FormState) {
  switch (field.id) {
    case 'rentAmount':
    case 'purchasePrice':
    case 'nightlyRate':
      return form.rentAmount;
    case 'securityDeposit':
    case 'damageDeposit':
      return form.cautionDeposit;
    case 'serviceCharge':
      return form.serviceCharge;
    case 'commencementDate':
      return form.startDate;
    case 'expirationDate':
      return form.endDate;
    case 'noticePeriodDays':
      return form.noticePeriodDays;
    case 'bookingReference':
      return form.bookingId;
    default:
      return form.details[field.id] ?? '';
  }
}

export default function NewEstateAgreementClient({ options }: { options: EstateAgreementOptions }) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY_FORM,
    listingId: options.initialListingId ?? '',
    agreementTypeId: options.initialAgreementTypeId ?? EMPTY_FORM.agreementTypeId,
  }));
  const [loadedDraft, setLoadedDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createdAgreementId, setCreatedAgreementId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<AgreementCategoryId>('tenancy');
  const [templateQuery, setTemplateQuery] = useState('');
  const [tenantQuery, setTenantQuery] = useState('');
  const [propertyQuery, setPropertyQuery] = useState('');
  const [localSaveLabel, setLocalSaveLabel] = useState('Changes are stored in this browser');
  const [uploadedDocument, setUploadedDocument] = useState<UploadedDocument | null>(null);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [uploading, setUploading] = useState(false);

  const selectedType = useMemo<AgreementTypeDefinition>(() => {
    return AGREEMENT_TYPES.find((type) => type.id === form.agreementTypeId) ?? AGREEMENT_TYPES[0];
  }, [form.agreementTypeId]);
  const selectedListing = options.listings.find((listing) => listing.id === form.listingId) ?? null;
  const selectedTenant = options.tenants.find((tenant) => tenant.id === form.tenantId) ?? null;
  const selectedBooking = selectedListing?.bookings.find((booking) => booking.id === form.bookingId) ?? null;
  const selectedTemplate = options.templates.find((template) => template.id === form.templateId) ?? null;

  const categoryTypes = useMemo(
    () => AGREEMENT_TYPES.filter((type) => type.category === selectedCategory && FEATURED_TYPE_IDS.has(type.id)),
    [selectedCategory]
  );
  const filteredTemplates = useMemo(() => {
    const query = templateQuery.trim().toLowerCase();
    return options.templates.filter((template) =>
      !query || `${template.name} ${template.propertyType ?? ''} ${template.tenancyType ?? ''} ${template.jurisdiction?.name ?? ''}`.toLowerCase().includes(query)
    );
  }, [options.templates, templateQuery]);
  const filteredTenants = useMemo(() => {
    const query = tenantQuery.trim().toLowerCase();
    return options.tenants.filter((tenant) => !query || `${tenant.fullName} ${tenant.email} ${tenant.phone ?? ''}`.toLowerCase().includes(query));
  }, [options.tenants, tenantQuery]);
  const filteredListings = useMemo(() => {
    const query = propertyQuery.trim().toLowerCase();
    return options.listings.filter((listing) =>
      !query || `${listing.title} ${listing.address} ${listing.area} ${listing.city ?? ''} ${listing.state} ${listing.unit?.unitNumber ?? ''} ${listing.unit?.building?.name ?? ''}`.toLowerCase().includes(query)
    );
  }, [options.listings, propertyQuery]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          form?: Partial<FormState>;
          step?: number;
          agreementId?: string;
          uploadedDocument?: UploadedDocument;
          extraction?: ExtractionResult | null;
        };
        if (parsed.form) setForm((current) => ({ ...current, ...parsed.form, clauses: { ...current.clauses, ...(parsed.form?.clauses ?? {}) }, details: { ...current.details, ...(parsed.form?.details ?? {}) } }));
        if (parsed.step && parsed.step >= 1 && parsed.step <= STEPS.length) setStep(parsed.step);
        if (parsed.agreementId) setCreatedAgreementId(parsed.agreementId);
        if (parsed.uploadedDocument) setUploadedDocument(parsed.uploadedDocument);
        if (parsed.extraction) setExtraction(parsed.extraction);
      }
    } catch {
      // A local draft is a convenience only. The server remains the source of truth.
    } finally {
      setLoadedDraft(true);
    }
  }, []);

  useEffect(() => {
    if (!loadedDraft) return;
    const timeout = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ form, step, agreementId: createdAgreementId, uploadedDocument, extraction }));
        setLocalSaveLabel(`Saved locally at ${new Date().toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}`);
      } catch {
        setLocalSaveLabel('Local save is unavailable in this browser');
      }
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [createdAgreementId, extraction, form, loadedDraft, step, uploadedDocument]);

  useEffect(() => {
    if (!form.agreementTypeId) return;
    const type = AGREEMENT_TYPES.find((item) => item.id === form.agreementTypeId);
    if (type) setSelectedCategory(type.category);
  }, [form.agreementTypeId]);

  useEffect(() => {
    if (!selectedListing) return;
    setForm((current) => ({
      ...current,
      jurisdictionState: current.jurisdictionState || selectedListing.state,
      rentAmount: current.rentAmount || String(selectedListing.price || ''),
      rentPeriod: current.rentPeriod === 'annually' && selectedListing.pricePeriod === 'month' ? 'monthly' : current.rentPeriod,
      cautionDeposit: current.cautionDeposit || (selectedListing.cautionDeposit ? String(selectedListing.cautionDeposit) : ''),
      serviceCharge: current.serviceCharge || (selectedListing.serviceCharge ? String(selectedListing.serviceCharge) : ''),
    }));
  }, [selectedListing]);

  useEffect(() => {
    if (!selectedBooking) return;
    setForm((current) => ({
      ...current,
      tenantId: current.tenantId || selectedBooking.guestId,
      startDate: current.startDate || dateInput(selectedBooking.checkIn),
      endDate: current.endDate || dateInput(selectedBooking.checkOut),
      rentAmount: current.rentAmount || String(selectedBooking.totalPrice),
      rentPeriod: 'nightly',
      details: {
        ...current.details,
        bookingReference: selectedBooking.id,
        occupants: String(selectedBooking.adults + selectedBooking.children),
        amountPaid: selectedBooking.paymentStatus === 'paid' ? String(selectedBooking.totalPrice) : '',
      },
    }));
  }, [selectedBooking]);

  const setFormValue = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const setDetail = (key: string, value: string) => {
    setForm((current) => ({ ...current, details: { ...current.details, [key]: value } }));
  };

  const setClause = (key: string, value: string) => {
    setForm((current) => ({ ...current, clauses: { ...current.clauses, [key]: value } }));
  };

  const uploadAgreement = async (file: File) => {
    const accepted = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!accepted.includes(file.type) && !/\.(pdf|docx?)$/i.test(file.name)) {
      toast({
        title: 'Unsupported agreement file',
        description: 'Upload a PDF, DOC, or DOCX file.',
        variant: 'destructive',
      });
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast({
        title: 'File is too large',
        description: 'Agreement files must be 20 MB or smaller.',
        variant: 'destructive',
      });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', 'agreement');
      const response = await fetch('/api/agreements/upload', {
        method: 'POST',
        body: formData,
      });
      const result = (await response.json()) as {
        document?: UploadedDocument;
        extraction?: ExtractionResult;
        error?: string;
      };
      if (!response.ok || !result.document) {
        throw new Error(result.error || 'The agreement could not be uploaded.');
      }

      setUploadedDocument(result.document);
      setExtraction(result.extraction ?? null);
      if (result.extraction) {
        const detectedType = AGREEMENT_TYPES.find(
          (type) => type.label.toLowerCase() === result.extraction?.fields.agreementType?.toLowerCase()
        );
        if (detectedType) {
          setForm((current) => ({
            ...current,
            agreementTypeId: detectedType.id,
            category: detectedType.category,
            classification: detectedType.classification,
            type: detectedType.baseType,
          }));
        }
        setForm((current) => ({
          ...current,
          startDate: current.startDate || result.extraction?.fields.commencementDate || '',
          endDate: current.endDate || result.extraction?.fields.expirationDate || '',
          rentAmount: current.rentAmount || result.extraction?.fields.amount || '',
          rentPeriod: !current.rentAmount && result.extraction?.fields.rentPeriod ? result.extraction.fields.rentPeriod as typeof current.rentPeriod : current.rentPeriod,
          cautionDeposit: current.cautionDeposit || result.extraction?.fields.securityDeposit || '',
          details: {
            ...current.details,
            paymentTerms: result.extraction?.fields.paymentTerms || current.details.paymentTerms || '',
            terminationTerms: result.extraction?.fields.terminationTerms || current.details.terminationTerms || '',
            specialClauses: result.extraction?.fields.specialClauses || current.details.specialClauses || '',
          },
        }));
      }
      toast({
        title: 'Agreement uploaded',
        description: 'Review the extracted fields against the original before submitting.',
      });
    } catch (error) {
      toast({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
    }
  };

  const chooseType = (type: AgreementTypeDefinition) => {
    setForm((current) => ({
      ...current,
      agreementTypeId: type.id,
      category: type.category,
      classification: type.classification,
      type: type.baseType,
      bookingId: type.baseType === 'short_let' ? current.bookingId : '',
    }));
  };

  const chooseListing = (listingId: string) => {
    const listing = options.listings.find((item) => item.id === listingId);
    setForm((current) => ({
      ...current,
      listingId,
      bookingId: listing?.listingType === 'short_let' ? current.bookingId : '',
      tenantId: listing?.listingType === 'short_let' ? current.tenantId : current.tenantId,
      jurisdictionState: listing?.state ?? current.jurisdictionState,
      rentAmount: listing?.price ? String(listing.price) : current.rentAmount,
      rentPeriod: listing?.pricePeriod === 'night' ? 'nightly' : listing?.pricePeriod === 'month' ? 'monthly' : listing?.pricePeriod === 'year' ? 'annually' : current.rentPeriod,
      cautionDeposit: listing?.cautionDeposit ? String(listing.cautionDeposit) : current.cautionDeposit,
      serviceCharge: listing?.serviceCharge ? String(listing.serviceCharge) : current.serviceCharge,
    }));
  };

  const validation = useMemo(() => {
    const errors: string[] = [];
    const warnings: string[] = [];
    if (!form.agreementTypeId) errors.push('Choose an agreement type.');
    if (form.creationMethod === 'template' && !form.templateId) errors.push('Choose an approved template.');
    if (form.creationMethod === 'upload' && !uploadedDocument) errors.push('Upload the existing agreement.');
    if (!form.listingId) errors.push('Select a managed property.');
    if (!form.tenantId) errors.push('Select a tenant or booking guest.');
    if (!form.startDate || !form.endDate) errors.push('Set the agreement dates.');
    if (form.startDate && form.endDate && new Date(form.endDate) <= new Date(form.startDate)) errors.push('The expiry date must be after the commencement date.');
    if (!form.rentAmount || Number(form.rentAmount) < 0) errors.push('Enter the financial consideration.');
    if (selectedType.baseType === 'short_let' && !form.bookingId) errors.push('Select a confirmed or pending shortlet booking.');
    if (selectedListing?.unit?.maintenanceBlocked) warnings.push('This unit has an open maintenance ticket and may not be ready for handover.');
    if (selectedListing?.unit?.building?.isArchived || selectedListing?.unit?.building?.operationalStatus !== 'operational') warnings.push('The selected building is not marked operational.');
    if (selectedListing?.activeAgreements.length) warnings.push('This property has an active or pending agreement. Confirm that you are not creating an overlapping tenancy.');
    if (selectedListing?.owner && !selectedListing.owner.idVerified) warnings.push('The registered owner has not completed identity verification. Internal review may be required.');
    if (selectedType.fields.some((field) => field.required && !fieldUsesCoreValue(field.id) && !typeFieldValue(field, form))) errors.push('Complete all required type-specific fields.');
    if (selectedType.id === 'guarantor_agreement' && !form.guarantorName) errors.push('Add the required guarantor details.');
    return { errors, warnings };
  }, [form, selectedListing, selectedType, uploadedDocument]);

  const stepErrors = (stepNumber: number) => {
    if (stepNumber === 1) return [!form.agreementTypeId && 'Choose an agreement type.', form.creationMethod === 'template' && !form.templateId && 'Choose an approved template.', form.creationMethod === 'upload' && !uploadedDocument && 'Upload the existing agreement.'].filter(Boolean) as string[];
    if (stepNumber === 2) return [!form.listingId && 'Select a property.', !form.tenantId && 'Select a tenant or booking guest.', selectedType.baseType === 'short_let' && !form.bookingId && 'Select a shortlet booking.'].filter(Boolean) as string[];
    if (stepNumber === 3) return [!form.startDate && 'Set a commencement date.', !form.endDate && 'Set an expiry date.', form.startDate && form.endDate && new Date(form.endDate) <= new Date(form.startDate) && 'Expiry must be after commencement.', !form.rentAmount && 'Enter the financial consideration.'].filter(Boolean) as string[];
    if (stepNumber === 4) return selectedType.fields.filter((field) => field.required && !fieldUsesCoreValue(field.id) && !typeFieldValue(field, form)).map((field) => `${field.label} is required.`);
    return [];
  };

  const stepComplete = (stepNumber: number) => stepErrors(stepNumber).length === 0;
  const canContinue = step === STEPS.length || stepComplete(step);
  const totalCommitment = Number(form.rentAmount || 0) + Number(form.cautionDeposit || 0) + Number(form.serviceCharge || 0);

  const buildPayload = (submitForReview: boolean) => ({
    listingId: form.listingId,
    tenantId: form.tenantId,
    type: form.type,
    startDate: toIso(form.startDate),
    endDate: toIso(form.endDate),
    rentAmount: Number(form.rentAmount),
    rentPeriod: form.rentPeriod,
    cautionDeposit: form.cautionDeposit ? Number(form.cautionDeposit) : undefined,
    serviceCharge: form.serviceCharge ? Number(form.serviceCharge) : undefined,
    noticePeriodDays: Number(form.noticePeriodDays || 30),
    jurisdictionState: form.jurisdictionState || selectedListing?.state || undefined,
    agreementTypeId: form.agreementTypeId,
    agreementTitle: selectedType.label,
    category: form.category,
    classification: form.classification,
    transactionType: selectedType.transactionType,
    creationMethod: form.creationMethod,
    sourceDocumentId: form.creationMethod === 'upload' ? uploadedDocument?.id : undefined,
    sourceDocumentUrl: form.creationMethod === 'upload' ? uploadedDocument?.url : undefined,
    sourceDocumentName: form.creationMethod === 'upload' ? uploadedDocument?.name : undefined,
    extraction: form.creationMethod === 'upload' ? extraction ?? undefined : undefined,
    submitForReview,
    signatureMode: form.signatureMode,
    additionalSignatories: form.guarantorName
      ? [{ name: form.guarantorName, email: form.guarantorEmail, role: form.guarantorRole }]
      : [],
    templateVars: {
      templateId: form.creationMethod === 'template' && form.templateId!=='builtin' ? form.templateId : null,
      templateVersion: selectedTemplate?.version ?? null,
      organizationId: selectedListing?.organization.id ?? null,
      bookingId: form.bookingId || null,
      clauses: form.clauses,
      details: form.details,
      sourceDocument: form.creationMethod === 'upload' ? uploadedDocument : null,
      parties: {
        guarantor: form.guarantorName
          ? { name: form.guarantorName, email: form.guarantorEmail, role: form.guarantorRole }
          : null,
      },
      inventoryCheck: {
        activeAgreementCount: selectedListing?.activeAgreements.length ?? 0,
        maintenanceBlocked: selectedListing?.unit?.maintenanceBlocked ?? false,
      },
    },
  });

  const saveDraft = async (submitForReview: boolean) => {
    if (createdAgreementId) {
      router.push(`/dashboard/estate-manager/agreements/${createdAgreementId}/sign`);
      return;
    }
    if (validation.errors.length) {
      setStep(Math.min(STEPS.length, Math.max(1, stepErrors(1).length ? 1 : stepErrors(2).length ? 2 : stepErrors(3).length ? 3 : 4)));
      toast({ title: 'Complete the required fields', description: validation.errors[0], variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/agreements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(submitForReview)),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || copyText('operations.theAgreementCouldNotBeSaved'));
      setCreatedAgreementId(result.data.id);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ form, step, agreementId: result.data.id, uploadedDocument, extraction }));
      toast({
        title: submitForReview ? 'Draft sent for internal review' : 'Agreement draft saved',
        description: 'The property and parties are linked to this agreement record.',
      });
      router.push(`/dashboard/estate-manager/agreements/${result.data.id}/sign`);
    } catch (error) {
      toast({ title: 'Could not save agreement', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const renderDynamicField = (field: AgreementDetailField) => {
    if (fieldUsesCoreValue(field.id)) return null;
    const value = typeFieldValue(field, form);
    const inputType = field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : field.kind === 'email' ? 'email' : field.kind === 'tel' ? 'tel' : 'text';
    return (
      <div key={field.id} className={cn('space-y-2', field.kind === 'textarea' && 'md:col-span-2')}>
        <Label htmlFor={`detail-${field.id}`}>{field.label}{field.required ? ' *' : ''}</Label>
        {field.kind === 'textarea' ? (
          <Textarea id={`detail-${field.id}`} value={value} onChange={(event) => setDetail(field.id, event.target.value)} placeholder={field.placeholder} rows={4} />
        ) : (
          <Input id={`detail-${field.id}`} type={inputType} value={value} onChange={(event) => setDetail(field.id, event.target.value)} placeholder={field.placeholder} />
        )}
        {field.help && <p className="text-xs text-zinc-500 dark:text-zinc-400">{field.help}</p>}
      </div>
    );
  };

  return (
    <main className="min-h-full bg-[#F8FAFC] px-4 pb-32 pt-6 dark:bg-black sm:px-6 lg:px-8" aria-labelledby="agreement-title">
      <div className="mx-auto max-w-[1480px] space-y-6">
        <header className="flex flex-col justify-between gap-5 border-b border-zinc-200 pb-5 dark:border-zinc-800 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <FileCheck2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 id="agreement-title" className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">Create new agreement</h1>
                <p className="mt-1 max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">Prepare, configure and execute an agreement from your registered estate inventory.</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 hidden text-xs text-zinc-500 dark:text-zinc-400 md:inline">Reference generated when saved</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void saveDraft(false)} disabled={saving} specular>
              <Save className="mr-2 h-4 w-4" aria-hidden="true" /> {copyText('common.saveDraft')}
            </Button>
            <Button type="button" variant="ghost" size="sm" asChild>
              <Link href="/support"><CircleHelp className="mr-2 h-4 w-4" aria-hidden="true" /> Agreement guide</Link>
            </Button>
          </div>
        </header>

        <div className="flex items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />{localSaveLabel}</span>
          <span>{Math.round(((step - 1) / (STEPS.length - 1)) * 100)}% through workflow</span>
        </div>

        <nav aria-label={copyText('operations.agreementCreationSteps')} className="grid gap-2 overflow-x-auto md:grid-cols-6">
          {STEPS.map((item, index) => {
            const number = index + 1;
            const complete = number < step;
            const attention = stepErrors(number).length > 0;
            return (
              <button
                type="button"
                key={item.label}
                onClick={() => number <= step && setStep(number)}
                disabled={number > step}
                aria-current={number === step ? 'step' : undefined}
                className={cn('min-w-[150px] rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', number === step ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900', number > step && 'cursor-not-allowed opacity-60')}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold', complete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : number === step ? 'bg-emerald-600 text-white' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400')}>
                    {complete ? <Check className="h-4 w-4" aria-label={copyText('common.complete')} /> : number}
                  </span>
                  {attention && number <= step && <AlertTriangle className="h-4 w-4 text-amber-500" aria-label={copyText('common.needsAttention')} />}
                </span>
                <span className="mt-3 block text-sm font-medium text-zinc-900 dark:text-white">{item.label}</span>
                <span className="mt-1 block text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">{item.note}</span>
              </button>
            );
          })}
        </nav>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0 rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            {step === 1 && (
              <div className="space-y-7 p-5 sm:p-7">
                <SectionIntro title="Agreement type and document source" description="Choose the agreement type, then start from an approved template or upload an existing document for extraction and review." />
                <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                  {AGREEMENT_CATEGORIES.filter((category) => category.id !== 'supporting').map((category) => (
                    <button type="button" key={category.id} onClick={() => setSelectedCategory(category.id)} className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', selectedCategory === category.id ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'border-zinc-200 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-400')}>
                      {category.shortLabel}
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {categoryTypes.map((type) => (
                    <button type="button" key={type.id} onClick={() => chooseType(type)} className={cn('rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', form.agreementTypeId === type.id ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700')}>
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"><FileText className="h-4 w-4" aria-hidden="true" /></span>
                        {form.agreementTypeId === type.id && <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />}
                      </div>
                      <span className="mt-4 block text-sm font-semibold text-zinc-950 dark:text-white">{type.label}</span>
                      <span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{type.description}</span>
                      <span className="mt-3 block text-[11px] text-zinc-500 dark:text-zinc-500">Approval route: {type.approvalRoute === 'none' ? 'Direct issue' : type.approvalRoute.replace('_', ' ')}</span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Only agreement types with an active estate-manager creation workflow are shown. Renewals, amendments and supporting documents must be started from an existing agreement record.</p>
                <div className="space-y-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Document source</h3>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Start from an approved template or upload an agreement prepared outside PropatiBox for extraction and review.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button type="button" onClick={() => setFormValue('creationMethod', 'template')} className={cn('rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', form.creationMethod === 'template' ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700')}>
                      <FileCheck2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                      <span className="mt-3 block text-sm font-semibold text-zinc-950 dark:text-white">Use approved template</span>
                      <span className="mt-1 block text-xs leading-5 text-zinc-500">Populate a versioned PropatiBox legal source.</span>
                    </button>
                    <button type="button" onClick={() => setFormValue('creationMethod', 'upload')} className={cn('rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', form.creationMethod === 'upload' ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700')}>
                      <Upload className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                      <span className="mt-3 block text-sm font-semibold text-zinc-950 dark:text-white">{copyText('operations.uploadExistingAgreement')}</span>
                      <span className="mt-1 block text-xs leading-5 text-zinc-500">Preserve the original and review extracted fields.</span>
                    </button>
                  </div>
                  {form.creationMethod === 'upload' && (
                    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                      {!uploadedDocument ? (
                        <button type="button" disabled={uploading} onClick={() => uploadInputRef.current?.click()} className="flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 px-5 py-8 text-center transition-colors hover:border-emerald-400 hover:bg-emerald-50/40 disabled:cursor-wait disabled:opacity-60 dark:border-zinc-700 dark:hover:border-emerald-700 dark:hover:bg-emerald-500/5">
                          <Upload className="h-6 w-6 text-zinc-500" aria-hidden="true" />
                          <span className="mt-3 text-sm font-semibold text-zinc-950 dark:text-white">{uploading ? 'Uploading and extracting…' : 'Choose an agreement file'}</span>
                          <span className="mt-1 text-xs text-zinc-500">PDF, DOC or DOCX · maximum 20 MB</span>
                        </button>
                      ) : (
                        <div className="flex items-start gap-3">
                          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-950 dark:text-white">{uploadedDocument.name}</p><p className="mt-1 text-xs text-zinc-500">Original preserved · {extraction?.providerMessage || 'Manual verification required'}</p></div>
                          <button type="button" onClick={() => { setUploadedDocument(null); setExtraction(null); }} className="text-xs font-medium text-rose-600 hover:underline">{copyText('common.remove')}</button>
                        </div>
                      )}
                      <input ref={uploadInputRef} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAgreement(file); event.target.value = ''; }} />
                      {extraction?.warnings.length ? <p className="mt-3 text-xs leading-5 text-amber-700 dark:text-amber-300">{extraction.warnings[0]} Confirm all extracted values against the original.</p> : null}
                    </div>
                  )}
                </div>
                {form.creationMethod === 'template' && (
                <div className="space-y-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                    <div><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Approved template library</h3><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Active templates are the only document sources available for creation.</p></div>
                    <Input value={templateQuery} onChange={(event) => setTemplateQuery(event.target.value)} placeholder={copyText('operations.searchTemplates')} className="sm:max-w-xs" aria-label="Search approved templates" />
                  </div>
                  {filteredTemplates.length === 0 ? (
                    <EmptyPanel title="No approved templates available" description="An administrator must activate a template for this jurisdiction before an executable agreement can be prepared." />
                  ) : (
                    <div className="grid gap-2">
                      {filteredTemplates.map((template) => (
                        <button type="button" key={template.id} onClick={() => setFormValue('templateId', template.id)} className={cn('flex items-start justify-between gap-4 rounded-lg border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', form.templateId === template.id ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700')}>
                          <span className="min-w-0"><span className="block text-sm font-medium text-zinc-950 dark:text-white">{template.name}</span><span className="mt-1 block text-xs text-zinc-500">Version {template.version} · {template.jurisdiction?.name ?? 'Jurisdiction not specified'} · {template.language.toUpperCase()}</span><span className="mt-2 block text-[11px] text-zinc-500">{template.mandatoryClauseCount} mandatory clause group{template.mandatoryClauseCount === 1 ? '' : 's'} · Reviewed {dateLabel(template.effectiveDate)}</span></span>
                          {form.templateId === template.id && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  )}
                  {form.templateId && <p className="text-xs text-emerald-700 dark:text-emerald-300">Selected source: {selectedTemplate?.name ?? copyText('operations.template')} version {selectedTemplate?.version ?? ''}.</p>}
                </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-7 p-5 sm:p-7">
                <SectionIntro title="Property and parties" description="Link the agreement to registered inventory and verified records. The estate manager is recorded as the preparer, not the property owner." />
                <div className="space-y-3">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{copyText('operations.managedProperty')}</h3><p className="mt-1 text-xs text-zinc-500">Estate, building and unit data is inherited from the selected listing.</p></div><Input value={propertyQuery} onChange={(event) => setPropertyQuery(event.target.value)} placeholder="Search estate, building or unit" className="sm:max-w-xs" aria-label="Search managed properties" /></div>
                  {filteredListings.length === 0 ? <EmptyPanel title="No managed inventory found" description="Add an estate listing or unit to your organization before creating an agreement." actionHref="/dashboard/estate-manager/portfolio" actionLabel="Open portfolio" /> : <div className="grid gap-2">{filteredListings.map((listing) => <PropertyChoice key={listing.id} listing={listing} selected={form.listingId === listing.id} onSelect={() => chooseListing(listing.id)} />)}</div>}
                </div>
                {selectedListing && <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950"><div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" /><div><p className="text-sm font-semibold text-zinc-950 dark:text-white">Property eligibility check</p><div className="mt-2 space-y-1 text-xs text-zinc-600 dark:text-zinc-400"><p>{selectedListing.activeAgreements.length ? `${selectedListing.activeAgreements.length} active or pending agreement record${selectedListing.activeAgreements.length === 1 ? '' : 's'} found.` : 'No active or pending agreement found for this property.'}</p><p>{selectedListing.unit?.maintenanceBlocked ? 'Maintenance restriction detected. Review before handover.' : 'No open maintenance restriction found on the unit.'}</p><p>{selectedListing.unit?.occupancy ?? copyText('operations.inventory')} · {selectedListing.unit?.status ?? 'Listing status not available'}</p></div></div></div></div>}
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="space-y-3"><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Registered owner</h3>{selectedListing ? <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><div className="flex items-start justify-between gap-3"><div><p className="font-medium text-zinc-950 dark:text-white">{selectedListing.owner.fullName}</p><p className="mt-1 text-xs text-zinc-500">{selectedListing.owner.email} · {selectedListing.owner.phone ?? 'No phone'}</p></div><StatusMark label={selectedListing.owner.idVerified ? copyText('common.identityVerified') : 'Verification needed'} ok={selectedListing.owner.idVerified} /></div><p className="mt-3 text-xs text-zinc-500">Authority is inherited from the organization-managed listing. The estate manager is not substituted for the owner.</p></div> : <EmptyPanel title="Select a property first" description="The registered property owner will appear here." />}</div>
                  <div className="space-y-3"><div className="flex items-end justify-between gap-3"><div><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Tenant or lessee</h3><p className="mt-1 text-xs text-zinc-500">Choose a tenant record already connected to this portfolio.</p></div><Input value={tenantQuery} onChange={(event) => setTenantQuery(event.target.value)} placeholder="Search tenant" className="max-w-[180px]" aria-label="Search tenants" /></div>{filteredTenants.length === 0 ? <EmptyPanel title="No tenant records found" description="Only tenants already related to this organization are listed here." /> : <select value={form.tenantId} onChange={(event) => setFormValue('tenantId', event.target.value)} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white" aria-label={copyText('operations.selectTenant')}><option value="">{copyText('operations.selectTenant')}</option>{filteredTenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.fullName} · {tenant.email}</option>)}</select>}{selectedTenant && <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><div className="flex items-start justify-between gap-3"><div><p className="font-medium text-zinc-950 dark:text-white">{selectedTenant.fullName}</p><p className="mt-1 text-xs text-zinc-500">{selectedTenant.email} · {selectedTenant.phone ?? 'No phone'}</p></div><StatusMark label={selectedTenant.idVerified || selectedTenant.ninVerified ? 'Identity on file' : 'Verification needed'} ok={selectedTenant.idVerified || selectedTenant.ninVerified} /></div></div>}</div>
                </div>
                {selectedType.baseType === 'short_let' && selectedListing && <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-500/30 dark:bg-blue-500/10"><div><h3 className="text-sm font-semibold text-blue-950 dark:text-blue-100">Shortlet booking link</h3><p className="mt-1 text-xs text-blue-800/80 dark:text-blue-200/80">Shortlet agreements must reference a booking. Dates and guest details are inherited from the reservation.</p></div><select value={form.bookingId} onChange={(event) => setFormValue('bookingId', event.target.value)} className="h-10 w-full rounded-md border border-blue-200 bg-white px-3 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-blue-500/30 dark:bg-zinc-950 dark:text-white" aria-label="Select shortlet booking"><option value="">Select booking</option>{selectedListing.bookings.map((booking) => <option key={booking.id} value={booking.id}>{booking.id.slice(0, 10).toUpperCase()} · {booking.guestName ?? booking.guestEmail ?? copyText('common.guest')} · {booking.checkIn} to {booking.checkOut}</option>)}</select></div>}
                <div className="grid gap-5 border-t border-zinc-200 pt-6 md:grid-cols-3 dark:border-zinc-800"><div className="space-y-2 md:col-span-2"><Label htmlFor="guarantorName">Guarantor or additional signatory</Label><Input id="guarantorName" value={form.guarantorName} onChange={(event) => setFormValue('guarantorName', event.target.value)} placeholder="Optional unless required by the template" /><p className="text-xs text-zinc-500">Additional signatories are stored with their contractual role and remain subject to review.</p></div><div className="space-y-2"><Label htmlFor="guarantorEmail">{copyText('common.email')}</Label><Input id="guarantorEmail" type="email" value={form.guarantorEmail} onChange={(event) => setFormValue('guarantorEmail', event.target.value)} placeholder="name@example.com" /></div></div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-7 p-5 sm:p-7">
                <SectionIntro title="Financial and occupancy terms" description="Set the commercial terms that will be carried into the draft agreement and any downstream rent or booking schedule." />
                <div className="grid gap-5 md:grid-cols-2">
                  <Field label={copyText('operations.commencementDate')} htmlFor="startDate" required><Input id="startDate" type="date" value={form.startDate} onChange={(event) => setFormValue('startDate', event.target.value)} /></Field>
                  <Field label={copyText('workspace.expiryDate')} htmlFor="endDate" required><Input id="endDate" type="date" value={form.endDate} onChange={(event) => setFormValue('endDate', event.target.value)} /></Field>
                  <Field label={selectedType.baseType === 'sale' ? 'Purchase or consideration amount' : selectedType.baseType === 'short_let' ? 'Booking amount' : 'Rent or consideration'} htmlFor="rentAmount" required><Input id="rentAmount" type="number" min="0" value={form.rentAmount} onChange={(event) => setFormValue('rentAmount', event.target.value)} placeholder="0" /></Field>
                  <Field label={copyText('operations.paymentFrequency')} htmlFor="rentPeriod"><select id="rentPeriod" value={form.rentPeriod} onChange={(event) => setFormValue('rentPeriod', event.target.value as FormState['rentPeriod'])} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"><option value="monthly">{copyText('common.monthly')}</option><option value="quarterly">{copyText('operations.quarterly')}</option><option value="annually">{copyText('operations.annually')}</option><option value="weekly">Weekly</option><option value="nightly">Nightly</option></select></Field>
                  <Field label={selectedType.baseType === 'short_let' ? 'Damage or security deposit' : 'Security or caution deposit'} htmlFor="cautionDeposit"><Input id="cautionDeposit" type="number" min="0" value={form.cautionDeposit} onChange={(event) => setFormValue('cautionDeposit', event.target.value)} placeholder={copyText('common.optional')} /></Field>
                  <Field label={copyText('common.serviceCharge')} htmlFor="serviceCharge"><Input id="serviceCharge" type="number" min="0" value={form.serviceCharge} onChange={(event) => setFormValue('serviceCharge', event.target.value)} placeholder={copyText('common.optional')} /></Field>
                  <Field label="Notice period in days" htmlFor="noticePeriodDays"><Input id="noticePeriodDays" type="number" min="1" value={form.noticePeriodDays} onChange={(event) => setFormValue('noticePeriodDays', event.target.value)} /></Field>
                  <Field label="Jurisdiction state or region" htmlFor="jurisdictionState"><Input id="jurisdictionState" value={form.jurisdictionState} onChange={(event) => setFormValue('jurisdictionState', event.target.value)} placeholder={selectedListing?.state ?? 'State or region'} /></Field>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950"><div className="flex items-center justify-between gap-4"><div><p className="text-sm font-semibold text-zinc-950 dark:text-white">Itemised financial summary</p><p className="mt-1 text-xs text-zinc-500">This is an estimate until the draft is saved and payment allocation rules are applied.</p></div><span className="text-xl font-semibold tabular-nums text-zinc-950 dark:text-white">{money(totalCommitment)}</span></div><div className="mt-5 grid gap-3 text-sm sm:grid-cols-3"><SummaryMetric label="Primary consideration" value={money(form.rentAmount)} /><SummaryMetric label="Deposit" value={money(form.cautionDeposit)} /><SummaryMetric label={copyText('common.serviceCharge')} value={money(form.serviceCharge)} /></div></div>
                {selectedType.fields.filter((field) => !fieldUsesCoreValue(field.id)).length > 0 && <div className="space-y-4 border-t border-zinc-200 pt-6 dark:border-zinc-800"><div><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Type-specific terms</h3><p className="mt-1 text-xs text-zinc-500">Only fields supported by the selected agreement type are shown.</p></div><div className="grid gap-5 md:grid-cols-2">{selectedType.fields.filter((field) => !fieldUsesCoreValue(field.id)).map(renderDynamicField)}</div></div>}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-7 p-5 sm:p-7">
                <SectionIntro title="Clauses and responsibilities" description="Capture operational responsibilities as structured groups. Mandatory clauses from the selected template remain protected and are not silently replaced by this input." />
                <div className="grid gap-5 md:grid-cols-2">{CLAUSE_GROUPS.map((group) => <div key={group.id} className="space-y-2"><Label htmlFor={`clause-${group.id}`}>{group.label}</Label><Textarea id={`clause-${group.id}`} value={form.clauses[group.id] ?? ''} onChange={(event) => setClause(group.id, event.target.value)} placeholder={group.placeholder} rows={5} /><p className="text-[11px] text-zinc-500">Optional manager notes are carried into the review record.</p></div>)}</div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-500/30 dark:bg-amber-500/10"><div className="flex items-start gap-3"><LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" /><div><p className="text-sm font-semibold text-amber-950 dark:text-amber-100">Legal source remains authoritative</p><p className="mt-1 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">Custom conditions are review inputs. They do not claim statutory compliance and cannot remove mandatory template content.</p></div></div></div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-7 p-5 sm:p-7">
                <SectionIntro title="Review and document record" description={form.creationMethod === 'upload' ? 'Verify the linked records and extracted terms against the uploaded original before creating the draft.' : 'Verify the linked records and terms before creating the draft. The executable document is generated from the approved template after the draft record exists.'} />
                <div className="grid gap-3 md:grid-cols-2"><ReviewRow label={copyText('operations.agreementType')} value={selectedType.label} /><ReviewRow label={form.creationMethod === 'upload' ? 'Uploaded document' : copyText('operations.template')} value={form.creationMethod === 'upload' ? uploadedDocument?.name ?? 'Not uploaded' : selectedTemplate ? `${selectedTemplate.name} v${selectedTemplate.version}` : 'Not selected'} /><ReviewRow label={copyText('common.property')} value={selectedListing ? `${selectedListing.title} · ${selectedListing.unit?.unitNumber ?? 'Listing'}` : 'Not selected'} /><ReviewRow label="Registered owner" value={selectedListing?.owner.fullName ?? 'Not selected'} /><ReviewRow label="Tenant or guest" value={selectedTenant?.fullName ?? selectedBooking?.guestName ?? 'Not selected'} /><ReviewRow label="Agreement term" value={`${dateLabel(form.startDate)} to ${dateLabel(form.endDate)}`} /><ReviewRow label="Financial commitment" value={money(totalCommitment)} /><ReviewRow label={copyText('workflow.jurisdiction')} value={form.jurisdictionState || 'Not set'} /></div>
                <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"><div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Draft document preview</h3><p className="mt-1 text-xs text-zinc-500">Preview content is based on the current inputs. Final PDF generation and signing remain separate lifecycle steps.</p></div><FileText className="h-5 w-5 text-zinc-400" aria-hidden="true" /></div><div className="mt-5 rounded-lg bg-zinc-50 p-5 text-sm dark:bg-zinc-950"><p className="text-center text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">{selectedType.label}</p><h3 className="mt-3 text-center text-lg font-semibold text-zinc-950 dark:text-white">{selectedListing?.title ?? 'Property agreement'}</h3><p className="mt-2 text-center text-xs text-zinc-500">Between {selectedListing?.owner.fullName ?? 'registered owner'} {copyText('authentication.and')} {selectedTenant?.fullName ?? selectedBooking?.guestName ?? 'selected tenant'}</p><div className="mx-auto mt-6 grid max-w-2xl gap-4 border-t border-zinc-200 pt-4 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400 sm:grid-cols-3"><span><strong className="block text-zinc-900 dark:text-white">Commencement</strong>{dateLabel(form.startDate)}</span><span><strong className="block text-zinc-900 dark:text-white">Expiry</strong>{dateLabel(form.endDate)}</span><span><strong className="block text-zinc-900 dark:text-white">Consideration</strong>{money(form.rentAmount)} / {form.rentPeriod}</span></div></div></div>
                <div className="space-y-3"><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Validation checklist</h3>{[form.creationMethod === 'upload' ? 'Uploaded source document' : 'Approved type and template', 'Managed property and owner authority', 'Tenant or booking guest', 'Agreement dates and financial terms', 'No unresolved mandatory fields'].map((label, index) => <div key={label} className="flex items-center gap-3 text-sm"><span className={cn('flex h-5 w-5 items-center justify-center rounded-full', index === 4 && validation.errors.length ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300')}>{index === 4 && validation.errors.length ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}</span><span className="text-zinc-700 dark:text-zinc-300">{label}</span></div>)}</div>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-7 p-5 sm:p-7">
                <SectionIntro title="Execution and signatures" description="A saved draft is not an executed tenancy. Choose the signing order and send the record through the appropriate approval route." />
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="space-y-4"><div><h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Signatories</h3><p className="mt-1 text-xs text-zinc-500">These parties are recorded for the first draft version.</p></div>{[
                    { name: selectedListing?.owner.fullName ?? 'Registered owner', role: selectedType.signatureRoles[0] ?? 'Property owner', status: selectedListing?.owner.email ? 'Ready' : 'Missing email' },
                    { name: selectedTenant?.fullName ?? selectedBooking?.guestName ?? 'Selected tenant', role: selectedType.signatureRoles[1] ?? 'Tenant or lessee', status: form.tenantId ? 'Ready' : 'Missing party' },
                    ...(form.guarantorName ? [{ name: form.guarantorName, role: form.guarantorRole, status: form.guarantorEmail ? 'Ready' : 'Email required' }] : []),
                  ].map((signatory) => <div key={`${signatory.role}-${signatory.name}`} className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"><UserCheck className="h-4 w-4" aria-hidden="true" /></span><span className="min-w-0"><span className="block truncate text-sm font-medium text-zinc-950 dark:text-white">{signatory.name}</span><span className="mt-1 block truncate text-xs text-zinc-500">{signatory.role}</span></span></div><span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-300">{signatory.status}</span></div>)}</div>
                  <div className="space-y-4"><Field label="Signing order" htmlFor="signatureMode"><select id="signatureMode" value={form.signatureMode} onChange={(event) => setFormValue('signatureMode', event.target.value as FormState['signatureMode'])} className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"><option value="parallel">Parallel signing</option><option value="sequential">Sequential signing</option></select></Field><div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-5 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"><p className="font-semibold text-zinc-900 dark:text-white">Current execution state</p><p className="mt-2">The record will be saved as a draft. Sending it for approval does not mark the agreement executed or activate the unit.</p></div></div>
                </div>
                {validation.errors.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"><p className="font-semibold">Resolve before sending</p><ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{validation.errors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
              </div>
            )}
          </section>

          <aside className="h-fit space-y-4 lg:sticky lg:top-20">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Agreement context</h2><Building2 className="h-4 w-4 text-zinc-400" aria-hidden="true" /></div>{selectedListing?.coverImage ? <img src={selectedListing.coverImage} alt="" className="mt-4 h-36 w-full rounded-lg object-cover" /> : <div className="mt-4 flex h-36 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800"><Home className="h-8 w-8 text-zinc-400" aria-hidden="true" /></div>}<ContextRow label={copyText('common.property')} value={selectedListing?.title ?? 'Not selected'} /><ContextRow label="Estate / building" value={selectedListing ? `${selectedListing.organization.name} · ${selectedListing.unit?.building?.name ?? 'Listing record'}` : 'Not selected'} /><ContextRow label={copyText('common.unit')} value={selectedListing?.unit?.unitNumber ?? 'Not selected'} /><ContextRow label={copyText('common.owner')} value={selectedListing?.owner.fullName ?? 'Not selected'} /><ContextRow label={copyText('navigation.tenant')} value={selectedTenant?.fullName ?? selectedBooking?.guestName ?? 'Not selected'} /><ContextRow label={copyText('common.agreement')} value={selectedType.label} /><ContextRow label={form.creationMethod === 'upload' ? 'Source document' : copyText('operations.template')} value={form.creationMethod === 'upload' ? uploadedDocument?.name ?? 'Not uploaded' : selectedTemplate ? `v${selectedTemplate.version} · ${selectedTemplate.jurisdiction?.name ?? 'Jurisdiction pending'}` : 'Not selected'} /><div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800"><div className="flex items-center justify-between text-xs"><span className="text-zinc-500">Completion</span><span className="font-semibold text-zinc-950 dark:text-white">{Math.round(((step - 1) / (STEPS.length - 1)) * 100)}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-full rounded-full bg-emerald-500 transition-all duration-200" style={{ width: `${Math.max(8, ((step - 1) / (STEPS.length - 1)) * 100)}%` }} /></div><p className="mt-3 text-xs text-zinc-500">{validation.errors.length ? `${validation.errors.length} item${validation.errors.length === 1 ? '' : 's'} need attention` : 'Ready for the next workflow action'}</p></div></div>
            {validation.warnings.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-500/30 dark:bg-amber-500/10"><div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" /><div><h2 className="text-sm font-semibold text-amber-950 dark:text-amber-100">Review warnings</h2><ul className="mt-2 space-y-2 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">{validation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div></div></div>}
            <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"><div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" /><p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">Drafts preserve the selected records and terms. A unit becomes active only after the existing approval, signature and effective-date workflows complete.</p></div></div>
          </aside>
        </div>

        <footer className="sticky bottom-0 z-20 -mx-4 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 dark:border-zinc-800 dark:bg-zinc-950/95"><div className="mx-auto flex max-w-[1480px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><Button type="button" variant="ghost" onClick={() => step === 1 ? router.push('/dashboard/estate-manager/agreements') : setStep((current) => current - 1)}><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />{step === 1 ? copyText('operations.backToAgreements') : copyText('common.previous')}</Button><div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-2 hidden text-xs text-zinc-500 lg:inline">{canContinue ? 'Ready to continue' : `${stepErrors(step).length} required item${stepErrors(step).length === 1 ? '' : 's'}`}</span>{step < STEPS.length ? <Button type="button" onClick={() => canContinue && setStep((current) => current + 1)} disabled={!canContinue}>{copyText('common.continue')} <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" /></Button> : <><Button type="button" variant="outline" onClick={() => void saveDraft(false)} disabled={saving || validation.errors.length > 0}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="mr-2 h-4 w-4" aria-hidden="true" />}{copyText('common.saveDraft')}</Button><Button type="button" onClick={() => void saveDraft(true)} disabled={saving || validation.errors.length > 0}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />}Send for approval</Button></>}</div></div></footer>
      </div>
    </main>
  );
}

function SectionIntro({ title, description }: { title: string; description: string }) {
  return <div><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">{title}</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{description}</p></div>;
}

function Field({ label, htmlFor, required, children }: { label: string; htmlFor: string; required?: boolean; children: React.ReactNode }) {
  return <div className="space-y-2"><Label htmlFor={htmlFor}>{label}{required ? ' *' : ''}</Label>{children}</div>;
}

function PropertyChoice({ listing, selected, onSelect }: { listing: EstateAgreementOptions['listings'][number]; selected: boolean; onSelect: () => void }) {
  return <button type="button" onClick={onSelect} className={cn('flex items-start gap-4 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', selected ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700')}><span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">{listing.coverImage ? <img src={listing.coverImage} alt="" className="h-full w-full object-cover" /> : <Building2 className="h-5 w-5 text-zinc-400" aria-hidden="true" />}</span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-3"><span className="truncate text-sm font-semibold text-zinc-950 dark:text-white">{listing.title}</span>{selected && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />}</span><span className="mt-1 block truncate text-xs text-zinc-500">{listing.organization.name} · {listing.unit?.building?.name ?? 'Managed listing'} · Unit {listing.unit?.unitNumber ?? 'reference unavailable'}</span><span className="mt-2 block text-xs text-zinc-600 dark:text-zinc-400">{listing.address} · {listing.area}, {listing.state}</span><span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-500"><span>{listing.propertyType ?? listing.listingType}</span><span>{listing.bedrooms ?? 0} bed</span><span>{listing.bathrooms ?? 0} bath</span><span>{money(listing.price)} / {listing.pricePeriod ?? 'period'}</span></span></span></button>;
}

function StatusMark({ label, ok }: { label: string; ok: boolean }) {
  return <span className={cn('shrink-0 rounded-full px-2 py-1 text-[11px] font-medium', ok ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300')}>{label}</span>;
}

function EmptyPanel({ title, description, actionHref, actionLabel }: { title: string; description: string; actionHref?: string; actionLabel?: string }) {
  return <div className="rounded-lg border border-dashed border-zinc-300 p-6 text-center dark:border-zinc-700"><FileText className="mx-auto h-6 w-6 text-zinc-400" aria-hidden="true" /><p className="mt-3 text-sm font-medium text-zinc-900 dark:text-white">{title}</p><p className="mx-auto mt-1 max-w-md text-xs leading-5 text-zinc-500">{description}</p>{actionHref && actionLabel && <Button asChild variant="outline" size="sm" className="mt-4"><Link href={actionHref}>{actionLabel}</Link></Button>}</div>;
}

function SummaryMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"><p className="text-[11px] text-zinc-500">{label}</p><p className="mt-1 text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">{value}</p></div>;
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"><p className="text-xs text-zinc-500">{label}</p><p className="mt-1 text-sm font-medium text-zinc-950 dark:text-white">{value}</p></div>;
}

function ContextRow({ label, value }: { label: string; value: string }) {
  return <div className="border-b border-zinc-100 py-3 last:border-0 dark:border-zinc-800"><p className="text-[11px] text-zinc-500">{label}</p><p className="mt-1 truncate text-sm text-zinc-900 dark:text-white">{value}</p></div>;
}
