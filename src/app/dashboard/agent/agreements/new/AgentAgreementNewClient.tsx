'use client';


import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Info,
  Landmark,
  LoaderCircle,
  MapPin,
  Minus,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  AGREEMENT_CATEGORIES,
  AGREEMENT_TYPES,
  findAgreementType,
  findCategory,
  isRecord,
  stringFrom,
  type AgreementCategoryId,
  type AgreementDetailField,
} from '@/lib/agreements/catalog';
import { getAgreementWorkflow, getTemplateVars } from '@/lib/agreements/workflow';

type AgentProperty = {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  listingType: string;
  price: number;
  pricePeriod: string | null;
  cautionDeposit: number | null;
  serviceCharge: number | null;
  agencyFee: number | null;
  coverImage: string | null;
  owner: {
    id: string;
    fullName: string | null;
    email: string;
    phone: string | null;
  };
  canGenerate: boolean;
  canUpload: boolean;
  bookings: Array<{
    id: string;
    guestId: string;
    guestName: string;
    guestEmail: string;
    guestPhone: string | null;
    checkIn: string;
    checkOut: string;
    nights: number;
    total: number;
    paymentStatus: string;
  }>;
};

type AgreementClient = {
  id: string;
  fullName: string | null;
  email: string;
  phone?: string | null;
};

type InitialAgreement = {
  id: string;
  type: string;
  status: string;
  listingId: string;
  tenantId: string;
  templateVars: unknown;
  startDate: string | null;
  endDate: string | null;
  rentAmount: number;
  rentPeriod: string | null;
  cautionDeposit: number | null;
  serviceCharge: number | null;
  noticePeriodDays: number;
  specialClauses: string | null;
  listing: {
    id: string;
    title: string;
    address: string;
    area: string;
    state: string;
  };
  landlord: {
    id: string;
    fullName: string | null;
    email: string;
  };
  tenant: {
    id: string;
    fullName: string | null;
    email: string;
  };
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

type ExtraSignatory = {
  name: string;
  email: string;
  role: string;
};

const STEPS = [
  { id: 1, label: 'Agreement type', detail: 'Choose the document' },
  { id: 2, label: 'Creation method', detail: 'Upload or template' },
  { id: 3, label: 'Property & deal', detail: 'Use existing context' },
  { id: 4, label: 'Parties', detail: 'Principals and signers' },
  { id: 5, label: 'Terms & document', detail: 'Review and correct' },
  { id: 6, label: 'Review & route', detail: 'Save and submit' },
] as const;

const FORM_FIELD_CLASS =
  'mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.10] dark:bg-zinc-950 dark:text-white';

const EXTRACTION_LABELS: Record<string, string> = {
  title: 'Agreement title',
  agreementType: 'Agreement type',
  reference: 'Agreement reference',
  propertyAddress: 'Property address',
  propertyIdentifier: 'Property identifier',
  landlordName: 'Landlord / property owner',
  tenantName: 'Tenant / renter',
  buyerName: 'Buyer',
  sellerName: 'Seller',
  amount: 'Rent or purchase amount',
  securityDeposit: 'Security deposit',
  agencyFee: 'Agency fee',
  commission: 'Commission',
  paymentTerms: 'Payment terms',
  commencementDate: 'Commencement date',
  expirationDate: 'Expiration date',
  renewalTerms: 'Renewal conditions',
  terminationTerms: 'Termination conditions',
  specialClauses: 'Special clauses',
  signatories: 'Signatories',
};

function fileSize(bytes: number | null) {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatAddress(property: AgentProperty | undefined) {
  return property
    ? [property.address, property.area, property.state].filter(Boolean).join(', ')
    : '';
}

function shiftYear(value: string | null, years = 1) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  date.setFullYear(date.getFullYear() + years);
  return date.toISOString().slice(0, 10);
}

function dateInputValue(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function isoDateTime(value: string) {
  if (!value) return '';
  return new Date(`${value.length === 10 ? `${value}T00:00:00` : value}`).toISOString();
}

function toRentPeriod(value: string | null | undefined) {
  const period = (value || 'monthly').toLowerCase();
  if (period === 'night' || period === 'nightly') return 'nightly';
  if (period === 'week' || period === 'weekly') return 'weekly';
  if (period === 'year' || period === 'yearly' || period === 'annually') return 'annually';
  if (period === 'quarter' || period === 'quarterly') return 'quarterly';
  return 'monthly';
}

function initialDetails(initialAgreement: InitialAgreement | null) {
  if (!initialAgreement) return {} as Record<string, string>;
  const vars = getTemplateVars(initialAgreement.templateVars);
  const savedDetails = isRecord(vars.details) ? vars.details : {};
  return {
    ...Object.fromEntries(
      Object.entries(savedDetails).map(([key, value]) => [key, stringFrom(value)])
    ),
    rentAmount: String(initialAgreement.rentAmount || ''),
    rentPeriod: initialAgreement.rentPeriod || 'monthly',
    securityDeposit: initialAgreement.cautionDeposit
      ? String(initialAgreement.cautionDeposit)
      : '',
    serviceCharge: initialAgreement.serviceCharge
      ? String(initialAgreement.serviceCharge)
      : '',
    commencementDate: dateInputValue(initialAgreement.startDate),
    expirationDate: dateInputValue(initialAgreement.endDate),
    noticePeriodDays: String(initialAgreement.noticePeriodDays || 30),
    terminationTerms: initialAgreement.specialClauses || '',
  };
}

export default function AgentAgreementNewClient({
  properties,
  clients,
  initialAgreement,
  mode,
}: {
  properties: AgentProperty[];
  clients: AgreementClient[];
  initialAgreement: InitialAgreement | null;
  mode: 'create' | 'edit' | 'renew';
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const stepList = useRef<HTMLOListElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const supportingInputRef = useRef<HTMLInputElement>(null);
  const initialVars = getTemplateVars(initialAgreement?.templateVars);
  const existingWorkflow = getAgreementWorkflow(initialAgreement?.templateVars);
  const initialTypeId =
    stringFrom(initialVars.agreementTypeId) ||
    findAgreementType(initialAgreement?.type)?.id ||
    'tenancy_agreement';
  const initialType = findAgreementType(initialTypeId) ?? AGREEMENT_TYPES[0];

  const [step, setStep] = useState(1);
  useEffect(() => {
    const list = stepList.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [step]);
  const [category, setCategory] = useState<AgreementCategoryId>(initialType.category);
  const [typeSearch, setTypeSearch] = useState('');
  const [typeId, setTypeId] = useState(initialType.id);
  const [creationMethod, setCreationMethod] = useState<'template' | 'upload'>(
    stringFrom(initialVars.creationMethod) === 'upload' ? 'upload' : 'template'
  );
  const [propertyId, setPropertyId] = useState(initialAgreement?.listingId ?? '');
  const [clientId, setClientId] = useState(initialAgreement?.tenantId ?? '');
  const [bookingId, setBookingId] = useState('');
  const [dealId, setDealId] = useState(stringFrom(initialVars.dealId));
  const [title, setTitle] = useState(
    stringFrom(initialVars.agreementTitle) ||
      (mode === 'renew'
        ? `Renewal · ${initialType.label}`
        : initialType.label)
  );
  const [details, setDetails] = useState<Record<string, string>>(() =>
    initialDetails(initialAgreement)
  );
  const [sourceDocument, setSourceDocument] = useState<UploadedDocument | null>(() => {
    const source = isRecord(initialVars.sourceDocument) ? initialVars.sourceDocument : {};
    const url = stringFrom(source.url);
    return url
      ? {
          id: stringFrom(source.id),
          name: stringFrom(source.name, 'Uploaded agreement'),
          url,
          mimeType: null,
          sizeBytes: null,
          version: 1,
        }
      : null;
  });
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [extraction, setExtraction] = useState<ExtractionResult | null>(() => {
    const saved = existingWorkflow.extraction;
    return saved
      ? {
          mode: saved.mode,
          fields: saved.fields,
          confidence: saved.confidence,
          warnings: saved.warnings,
        }
      : null;
  });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadPhase, setUploadPhase] = useState('');
  const [supportingDocuments, setSupportingDocuments] = useState<
    Array<{ document: UploadedDocument; kind: string }>
  >([]);
  const [supportingUploading, setSupportingUploading] = useState('');
  const [correctedFields, setCorrectedFields] = useState<string[]>([]);
  const [verifiedFields, setVerifiedFields] = useState<string[]>([]);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [extraSignatoryName, setExtraSignatoryName] = useState('');
  const [extraSignatoryEmail, setExtraSignatoryEmail] = useState('');
  const [extraSignatoryRole, setExtraSignatoryRole] = useState('Guarantor');
  const [extraSignatories, setExtraSignatories] = useState<ExtraSignatory[]>(() =>
    existingWorkflow.signatories.slice(2).map((signatory) => ({
      name: signatory.name,
      email: signatory.email ?? '',
      role: signatory.role,
    }))
  );
  const [signatureMode, setSignatureMode] = useState<'parallel' | 'sequential'>(
    existingWorkflow.signatureMode
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<'draft' | 'review' | ''>('');

  const selectedType = useMemo(
    () =>
      findAgreementType(typeId) ??
      AGREEMENT_TYPES.find((item) => item.category === category) ??
      AGREEMENT_TYPES[0],
    [category, typeId]
  );
  const selectedProperty = useMemo(
    () => properties.find((property) => property.id === propertyId),
    [properties, propertyId]
  );
  const selectedBooking = selectedProperty?.bookings.find(
    (booking) => booking.id === bookingId
  );
  const clientOptions = useMemo(() => {
    const options = [...clients];
    if (
      initialAgreement?.tenant &&
      !options.some((client) => client.id === initialAgreement.tenant.id)
    ) {
      options.unshift(initialAgreement.tenant);
    }
    return options;
  }, [clients, initialAgreement]);
  const selectedClient = clientOptions.find((client) => client.id === clientId);
  const visibleTypes = useMemo(() => {
    const query = typeSearch.trim().toLowerCase();
    return AGREEMENT_TYPES.filter(
      (item) =>
        item.category === category &&
        (!query ||
          item.label.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query))
    );
  }, [category, typeSearch]);
  const previewUrl =
    localPreviewUrl ||
    (sourceDocument
      ? `${sourceDocument.url}${sourceDocument.mimeType === 'application/pdf' ? `#page=${previewPage}&zoom=${previewZoom}` : ''}`
      : '');
  const canUseSelectedProperty =
    selectedProperty &&
    (creationMethod === 'upload' ? selectedProperty.canUpload : selectedProperty.canGenerate);

  useEffect(() => {
    return () => {
      if (localPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    if (mode !== 'renew' || !initialAgreement) return;
    setDetails((current) => ({
      ...current,
      commencementDate: shiftYear(initialAgreement.startDate, 1),
      expirationDate: shiftYear(initialAgreement.endDate, 1),
    }));
  }, [initialAgreement, mode]);

  const updateDetail = (id: string, value: string) => {
    setDetails((current) => ({ ...current, [id]: value }));
    if (creationMethod === 'upload') {
      setCorrectedFields((current) =>
        current.includes(id) ? current : [...current, id]
      );
      setVerifiedFields((current) => current.filter((field) => field !== id));
    }
  };

  const chooseProperty = (property: AgentProperty) => {
    setPropertyId(property.id);
    setBookingId('');
    setClientId('');
    setDetails((current) => ({
      ...current,
      rentAmount: current.rentAmount || String(property.price || ''),
      rentPeriod: current.rentPeriod || toRentPeriod(property.pricePeriod),
      securityDeposit:
        current.securityDeposit ||
        (property.cautionDeposit ? String(property.cautionDeposit) : ''),
      serviceCharge:
        current.serviceCharge ||
        (property.serviceCharge ? String(property.serviceCharge) : ''),
    }));
  };

  const chooseBooking = (booking: AgentProperty['bookings'][number]) => {
    setBookingId(booking.id);
    setClientId(booking.guestId);
    setDetails((current) => ({
      ...current,
      bookingReference: booking.id,
      checkIn: `${booking.checkIn}T15:00`,
      checkOut: `${booking.checkOut}T11:00`,
      occupants: current.occupants || '1',
      nightlyRate: current.nightlyRate || String(booking.total / Math.max(1, booking.nights)),
      amountPaid: booking.paymentStatus === 'paid' ? String(booking.total) : current.amountPaid || '',
      outstandingBalance:
        booking.paymentStatus === 'paid'
          ? '0'
          : String(booking.total - Number(current.amountPaid || 0)),
    }));
  };

  const uploadDocument = (file: File) => {
    if (!['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type) &&
        !/\.(pdf|docx?)$/i.test(file.name)) {
      setError('Choose a PDF, DOC, or DOCX file.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('The document must be 20 MB or smaller.');
      return;
    }

    if (localPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(localPreviewUrl);
    setLocalPreviewUrl(URL.createObjectURL(file));
    setUploading(true);
    setUploadProgress(3);
    setUploadPhase('Uploading original document');
    setError('');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', 'agreement');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/agreements/upload');
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setUploadProgress(Math.max(4, Math.min(86, Math.round((event.loaded / event.total) * 86))));
    };
    xhr.upload.onload = () => {
      setUploadProgress(88);
      setUploadPhase('Extracting text and agreement fields');
    };
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as {
          document?: UploadedDocument;
          extraction?: ExtractionResult;
          error?: string;
        };
        if (xhr.status < 200 || xhr.status >= 300 || !payload.document) {
          throw new Error(payload.error || copyText('workflow.uploadFailed'));
        }
        setSourceDocument(payload.document);
        setUploadProgress(100);
        setUploadPhase('Extraction ready for review');
        if (payload.extraction) {
          setExtraction(payload.extraction);
          const detectedType = findAgreementType(payload.extraction.fields.agreementType);
          if (detectedType) {
            setTypeId(detectedType.id);
            setCategory(detectedType.category);
          }
          if (payload.extraction.fields.title) {
            setTitle(payload.extraction.fields.title);
          }
          const extracted=payload.extraction.fields;
          const amountField=(detectedType??selectedType).category==='sales'?'purchasePrice':(detectedType??selectedType).category==='short_let'?'nightlyRate':'rentAmount';
          setDetails((current) => ({
            ...current,
            [amountField]: current[amountField]||extracted.amount||'',
            ...Object.fromEntries(
              Object.entries(payload.extraction?.fields ?? {}).filter(
                ([key, value]) => !current[key]&&Boolean(value)
              )
            ),
          }));
        }
        toast({
          title: 'Document uploaded',
          description:
            payload.extraction?.mode === 'ocr'||payload.extraction?.mode==='text'
              ? 'Review the extracted fields against the original.'
              : 'Automated extraction is limited. Confirm the fields manually.',
        });
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : copyText('workflow.uploadFailed'));
      } finally {
        setUploading(false);
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setError('The document could not be uploaded. Check your connection and try again.');
    };
    xhr.send(formData);
  };

  const uploadSupporting = (file: File) => {
    setSupportingUploading(file.name);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', 'supporting');
    fetch('/api/agreements/upload', { method: 'POST', body: formData })
      .then(async (response) => {
        const payload = (await response.json()) as {
          document?: UploadedDocument;
          error?: string;
        };
        if (!response.ok || !payload.document) {
          throw new Error(payload.error || 'Supporting document upload failed.');
        }
        setSupportingDocuments((current) => [
          ...current,
          { document: payload.document as UploadedDocument, kind: 'supporting' },
        ]);
      })
      .catch((uploadError) => {
        toast({
          title: 'Supporting document not uploaded',
          description:
            uploadError instanceof Error ? uploadError.message : 'Try again.',
          variant: 'destructive',
        });
      })
      .finally(() => setSupportingUploading(''));
  };

  const removeDocument = () => {
    if (localPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(localPreviewUrl);
    setLocalPreviewUrl('');
    setSourceDocument(null);
    setExtraction(null);
    setUploadProgress(0);
    setUploadPhase('');
    setCorrectedFields([]);
    setVerifiedFields([]);
  };

  const validateStep = (targetStep: number) => {
    setError('');
    if (targetStep >= 1 && !selectedType) return 'Choose an agreement type.';
    if (targetStep >= 2 && creationMethod === 'upload' && !sourceDocument && !uploading) {
      return 'Upload the existing agreement before continuing.';
    }
    if (targetStep >= 4 && !selectedProperty) return 'Select the property for this agreement.';
    if (targetStep >= 4 && !canUseSelectedProperty) {
      return creationMethod === 'upload'
        ? 'Agreement uploading is not delegated for this property.'
        : 'Agreement generation is not delegated for this property.';
    }
    if (targetStep >= 5 && !selectedClient) return 'Assign the counterparty for this agreement.';
    if (targetStep >= 6) {
      if (!title.trim()) return 'Add an agreement title.';
      const start =
        details.commencementDate ||
        details.checkIn ||
        details.recordDate ||
        '';
      const end = details.expirationDate || details.checkOut || '';
      if (!start) return 'Add the commencement or record date.';
      if (!end) return 'Add the expiration or completion date.';
      if (new Date(end) <= new Date(start)) return 'The end date must be after the start date.';
    }
    return '';
  };

  const nextStep = () => {
    const next = Math.min(6, step + 1);
    const validation = validateStep(next);
    if (validation) {
      setError(validation);
      return;
    }
    setError('');
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const previousStep = () => {
    setError('');
    setStep((current) => Math.max(1, current - 1));
  };

  const saveAgreement = async (submitForReview: boolean) => {
    const validation = validateStep(6);
    if (validation) {
      setError(validation);
      return;
    }
    if (!selectedProperty || !selectedClient) return;
    if (submitForReview && creationMethod === 'upload' && !sourceDocument) {
      setError('Upload the original agreement before submitting it for review.');
      return;
    }

    const start =
      details.commencementDate ||
      details.checkIn ||
      details.recordDate ||
      new Date().toISOString().slice(0, 10);
    const end =
      details.expirationDate ||
      details.checkOut ||
      details.completionDate ||
      shiftYear(start, 1);
    const amount =
      selectedType.category === 'short_let'
        ? Number(details.nightlyRate || 0)
        : selectedType.category === 'sales'
          ? Number(details.purchasePrice || 0)
          : Number(details.rentAmount || 0);
    const rentPeriod =
      selectedType.category === 'short_let'
        ? 'nightly'
        : toRentPeriod(details.rentPeriod || selectedProperty.pricePeriod);

    const payload = {
      listingId: selectedProperty.id,
      tenantId: selectedClient.id,
      type: selectedType.baseType,
      startDate: isoDateTime(start),
      endDate: isoDateTime(end),
      rentAmount: Number.isFinite(amount) ? Math.max(0, amount) : 0,
      rentPeriod,
      cautionDeposit: Number(
        details.securityDeposit || details.damageDeposit || details.reservationDeposit || 0
      ),
      serviceCharge: Number(details.serviceCharge || 0),
      noticePeriodDays: Number(details.noticePeriodDays || 30),
      specialClauses: details.specialClauses || details.terminationTerms || '',
      riskTier: selectedType.approvalRoute === 'none' ? 'self_serve' : 'review_required',
      jurisdictionState: selectedProperty.state,
      agreementTitle: title,
      agreementTypeId: selectedType.id,
      category: selectedType.category,
      classification: selectedType.classification,
      creationMethod,
      transactionType: selectedType.transactionType,
      dealId: dealId || bookingId || undefined,
      sourceDocumentId: sourceDocument?.id,
      sourceDocumentUrl: sourceDocument?.url,
      sourceDocumentName: sourceDocument?.name,
      submitForReview,
      signatureMode,
      additionalSignatories: extraSignatories,
      extraction: extraction
        ? {
            mode: extraction.mode,
            fields: extraction.fields,
            confidence: extraction.confidence,
            warnings: extraction.warnings,
          }
        : undefined,
      templateVars: {
        details,
        bookingReference: details.bookingReference || undefined,
        supportingDocuments: supportingDocuments.map((item) => item.document),
        additionalSignatories: extraSignatories,
        renewedFrom: mode === 'renew' ? initialAgreement?.id : undefined,
      },
    };

    setSaving(submitForReview ? 'review' : 'draft');
    setError('');
    try {
      const response = await fetch(
        mode === 'edit' && initialAgreement
          ? `/api/agreements/${initialAgreement.id}`
          : '/api/agreements',
        {
          method: mode === 'edit' && initialAgreement ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const result = (await response.json()) as {
        data?: { id: string; status?: string };
        error?: string;
      };
      if (!response.ok || !result.data?.id) {
        throw new Error(result.error || copyText('operations.theAgreementCouldNotBeSaved'));
      }

      if (submitForReview && mode === 'edit' && initialAgreement) {
        const workflowResponse = await fetch(
          `/api/agreements/${initialAgreement.id}/workflow`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'submit_review',
              note: 'Submitted after draft edits.',
            }),
          }
        );
        const workflowResult = (await workflowResponse.json()) as { error?: string };
        if (!workflowResponse.ok) {
          throw new Error(
            workflowResult.error ||
              'The draft was saved, but it could not be submitted for review.'
          );
        }
      }

      toast({
        title: submitForReview ? 'Agreement submitted' : 'Agreement saved',
        description: submitForReview
          ? 'The document is now in the configured approval route.'
          : 'The draft is available in your agreements workspace.',
      });
      router.push(`/dashboard/agent/agreements/${result.data.id}`);
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : copyText('operations.theAgreementCouldNotBeSaved'));
    } finally {
      setSaving('');
    }
  };

  const addExtraSignatory = () => {
    if (!extraSignatoryName.trim() || !extraSignatoryRole.trim()) return;
    setExtraSignatories((current) => [
      ...current,
      {
        name: extraSignatoryName.trim(),
        email: extraSignatoryEmail.trim(),
        role: extraSignatoryRole.trim(),
      },
    ]);
    setExtraSignatoryName('');
    setExtraSignatoryEmail('');
  };

  const requiredDetailsComplete = selectedType.fields
    .filter((field) => field.required)
    .every((field) => {
      const value = details[field.id];
      return value !== undefined && value.trim() !== '';
    });

  return (
    <div className="pb-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>

          <h1 className="mt-1.5 text-balance text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            {mode === 'edit'
              ? 'Edit agreement draft'
              : mode === 'renew'
                ? 'Renew an existing agreement'
                : 'Create an agreement'}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-zinc-600 dark:text-zinc-400">
            Choose a document type, add the parties and review the terms before submitting.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          onClick={() => router.push('/dashboard/agent/agreements')}
        >
          <X className="h-4 w-4" />
          {copyText('common.close')}
        </Button>
      </header>

      <div className="grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)] 2xl:grid-cols-[220px_minmax(0,1fr)_290px]">
        <aside
          aria-label={copyText('operations.agreementCreationSteps')}
          className="min-w-0 rounded-xl border border-border bg-white p-2 lg:sticky lg:top-3 lg:self-start"
        >
          <ol ref={stepList} className="relative flex w-full min-w-0 gap-2 overflow-x-auto pb-1 lg:block lg:space-y-1 lg:overflow-visible">
            {STEPS.map((item) => {
              const active = step === item.id;
              const complete = step > item.id;
              return (
                <li key={item.id} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.id < step) setStep(item.id);
                    }}
                    disabled={item.id > step}
                    aria-current={active ? "step" : undefined}
                    className={`flex w-full min-w-[148px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors lg:min-w-0 ${
                      active
                        ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100'
                        : complete
                          ? 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                          : 'text-zinc-400 dark:text-zinc-600'
                    }`}
                  >
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-semibold ${
                        complete
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : active
                            ? 'border-emerald-600 bg-white text-emerald-700 dark:bg-zinc-900 dark:text-emerald-300'
                            : 'border-zinc-200 dark:border-white/10'
                      }`}
                    >
                      {complete ? <Check className="h-3.5 w-3.5" /> : item.id}
                    </span>
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap text-[12px] font-semibold lg:whitespace-normal">
                        {item.label}
                      </span>
                      <span className="hidden text-xs font-normal text-zinc-500 lg:block dark:text-zinc-400">
                        {item.detail}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        <section className="min-w-0 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900">
          <div className="flex flex-col gap-1 border-b border-zinc-200 px-5 py-4 dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">
                {copyText('common.step')} {step} of {STEPS.length}
              </span>
              {step === 6 ? (
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {selectedType.approvalRoute === 'none'
                    ? 'Agent issue within mandate'
                    : `${selectedType.approvalRoute} approval required`}
                </span>
              ) : null}
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">
              {STEPS[step - 1].label}
            </h2>
            <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
              {step === 1
                ? 'Select the exact document. Fields and approval rules adapt to your choice.'
                : step === 2
                  ? 'Upload a document prepared elsewhere or start from an approved platform template.'
                  : step === 3
                    ? 'Pull property, transaction and booking data from your active workspace.'
                    : step === 4
                      ? 'Assign the principal parties. Agents become signatories only when expressly authorised.'
                      : step === 5
                        ? 'Review the source document and correct any extracted or transaction information.'
                        : 'Check the route, signatures and disclosure before saving.'}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            {error ? (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-900 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex-1">{error}</span>
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Dismiss error"
                  className="rounded p-0.5 text-rose-700 hover:bg-rose-100 dark:text-rose-200 dark:hover:bg-rose-500/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            {step === 1 ? (
              <div>
                <div className="grid gap-5 md:grid-cols-[190px_minmax(0,1fr)]">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Document family
                    </p>
                    <div className="space-y-1">
                      {AGREEMENT_CATEGORIES.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCategory(item.id)}
                          className={`flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left transition-colors ${
                            category === item.id
                              ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100'
                              : 'text-zinc-600 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
                          }`}
                        >
                          <span className="mt-0.5 text-[11px] font-semibold text-zinc-400">
                            {AGREEMENT_TYPES.filter((type) => type.category === item.id).length}
                          </span>
                          <span>
                            <span className="block text-[13px] font-semibold">{item.shortLabel}</span>
                            <span className="mt-0.5 block text-[10px] leading-4 opacity-75">
                              {item.description}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                          {findCategory(category)?.label}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {findCategory(category)?.description}
                        </p>
                      </div>
                      <label className="relative w-full sm:w-52">
                        <span className="sr-only">Search agreement types</span>
                        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                        <input
                          value={typeSearch}
                          onChange={(event) => setTypeSearch(event.target.value)}
                          placeholder="Search this category"
                          className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-8 pr-2.5 text-xs outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white"
                        />
                      </label>
                    </div>
                    <div className="mt-3 max-h-[440px] space-y-1 overflow-y-auto pr-1">
                      {visibleTypes.map((item) => {
                        const active = typeId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setTypeId(item.id);
                              if (!title || AGREEMENT_TYPES.some((type) => type.label === title)) {
                                setTitle(item.label);
                              }
                            }}
                            className={`flex w-full items-start gap-3 rounded-lg border px-3 py-3 text-left transition-colors ${
                              active
                                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                                : 'border-transparent hover:border-zinc-200 hover:bg-zinc-50 dark:hover:border-white/[0.08] dark:hover:bg-zinc-800/40'
                            }`}
                          >
                            <span
                              className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md ${
                                active
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}
                            >
                              {active ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <FileText className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-semibold text-zinc-900 dark:text-white">
                                {item.label}
                              </span>
                              <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">
                                {item.description}
                              </span>
                              <span className="mt-1.5 flex flex-wrap gap-1">
                                <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-medium text-zinc-600 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-white/10">
                                  {item.classification}
                                </span>
                                <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-medium text-zinc-600 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-white/10">
                                  {item.approvalRoute === 'none'
                                    ? 'Issue within mandate'
                                    : `${item.approvalRoute} approval`}
                                </span>
                              </span>
                            </span>
                          </button>
                        );
                      })}
                      {visibleTypes.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                          No document type matches that search.
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <MethodChoice
                    selected={creationMethod === 'upload'}
                    icon={<Upload className="h-5 w-5" />}
                    title={copyText('operations.uploadExistingAgreement')}
                    description="For documents prepared by an owner, lawyer, agency or another authorised party."
                    points={['PDF, DOC or DOCX', 'OCR-assisted extraction', 'Original file preserved']}
                    onClick={() => setCreationMethod('upload')}
                  />
                  <MethodChoice
                    selected={creationMethod === 'template'}
                    icon={<FileCheck2 className="h-5 w-5" />}
                    title="Use platform agreement"
                    description={`Start from the approved ${selectedType.label.toLowerCase()} template and populate existing records.`}
                    points={['Type-aware fields', 'Configured approval route', 'Versioned document']}
                    onClick={() => setCreationMethod('template')}
                  />
                </div>

                {creationMethod === 'upload' ? (
                  <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08]">
                    {!sourceDocument && !uploading ? (
                      <button
                        type="button"
                        onClick={() => uploadInputRef.current?.click()}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          const file = event.dataTransfer.files[0];
                          if (file) uploadDocument(file);
                        }}
                        className="flex w-full flex-col items-center justify-center rounded-xl px-6 py-12 text-center transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/30"
                      >
                        <span className="grid h-12 w-12 place-items-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          <Upload className="h-5 w-5" />
                        </span>
                        <span className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">
                          Drop the agreement here
                        </span>
                        <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          or browse your device. PDF, DOC and DOCX up to 20 MB.
                        </span>
                      </button>
                    ) : (
                      <div className="p-4">
                        <div className="flex items-start gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            <FileText className="h-5 w-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                              {sourceDocument?.name || uploadPhase}
                            </p>
                            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                              {sourceDocument
                                ? `${sourceDocument.mimeType || 'Document'} · ${fileSize(sourceDocument.sizeBytes)}`
                                : uploadPhase}
                            </p>
                            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-[width] duration-200 motion-reduce:transition-none"
                                style={{ width: `${uploadProgress}%` }}
                              />
                            </div>
                            <p className="mt-1.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                              {uploadPhase} · {uploadProgress}%
                            </p>
                          </div>
                          {!uploading ? (
                            <button
                              type="button"
                              onClick={removeDocument}
                              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-800"
                              aria-label="Remove uploaded agreement"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          ) : (
                            <LoaderCircle className="h-4 w-4 animate-spin text-emerald-600 motion-reduce:animate-none" />
                          )}
                        </div>
                      </div>
                    )}
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) uploadDocument(file);
                        event.target.value = '';
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 rounded-lg bg-zinc-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between dark:bg-zinc-800/40">
                    <div className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-emerald-700 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-emerald-300 dark:ring-white/10">
                        <FileCheck2 className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                          {selectedType.label}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                          Approved template · {selectedType.fields.length} type-aware fields ·{' '}
                          {selectedType.approvalRoute === 'none'
                            ? 'agent issue within mandate'
                            : `${selectedType.approvalRoute} approval required`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                    >
                      Change type
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-5">
                <div>
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Assigned property
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        Only properties available under your current mandate are shown.
                      </p>
                    </div>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {properties.length} available
                    </span>
                  </div>
                  {properties.length === 0 ? (
                    <div className="mt-4 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-4 py-5 text-sm text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
                      You need an active assignment with agreement-generation or upload permission
                      before you can create an agreement.
                    </div>
                  ) : (
                    <div className="mt-3 grid max-h-[360px] gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                      {properties.map((property) => {
                        const active = property.id === propertyId;
                        return (
                          <button
                            key={property.id}
                            type="button"
                            onClick={() => chooseProperty(property)}
                            className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                              active
                                ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                                : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/[0.08] dark:hover:border-white/15 dark:hover:bg-zinc-800/40'
                            }`}
                          >
                            <span className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                              {property.coverImage ? (
                                <img
                                  src={property.coverImage}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="grid h-full w-full place-items-center text-zinc-400">
                                  <Building2 className="h-5 w-5" />
                                </span>
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-start gap-2">
                                <span className="line-clamp-1 flex-1 text-[13px] font-semibold text-zinc-900 dark:text-white">
                                  {property.title}
                                </span>
                                {active ? (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                ) : null}
                              </span>
                              <span className="mt-1 flex items-start gap-1 text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">
                                <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                <span className="line-clamp-2">
                                  {property.address}, {property.area}
                                </span>
                              </span>
                              <span className="mt-2 flex flex-wrap gap-1">
                                <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] font-medium capitalize text-zinc-600 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-white/10">
                                  {property.listingType.replace(/_/g, ' ')}
                                </span>
                                {!property.canGenerate && creationMethod === 'template' ? (
                                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                                    Generate blocked
                                  </span>
                                ) : null}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid gap-4 border-t border-zinc-200 pt-4 sm:grid-cols-2 dark:border-white/[0.08]">
                  <label>
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {copyText('workflow.transaction')}
                    </span>
                    <select
                      value={selectedType.transactionType}
                      disabled
                      className={FORM_FIELD_CLASS}
                    >
                      <option value={selectedType.transactionType}>
                        {selectedType.transactionType.replace(/_/g, ' ')}
                      </option>
                    </select>
                    <span className="mt-1 block text-[10px] text-zinc-500 dark:text-zinc-400">
                      Set by the agreement type. The property record supplies the rest.
                    </span>
                  </label>
                  <label>
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Associated deal or booking
                      <span className="ml-1 font-normal text-zinc-400">{copyText('common.optional')}</span>
                    </span>
                    {selectedType.category === 'short_let' &&
                    selectedProperty?.bookings.length ? (
                      <select
                        value={bookingId}
                        onChange={(event) => {
                          const booking = selectedProperty.bookings.find(
                            (item) => item.id === event.target.value
                          );
                          if (booking) chooseBooking(booking);
                          else setBookingId('');
                        }}
                        className={FORM_FIELD_CLASS}
                      >
                        <option value="">Choose a booking</option>
                        {selectedProperty.bookings.map((booking) => (
                          <option key={booking.id} value={booking.id}>
                            {booking.guestName} · {booking.checkIn} to {booking.checkOut}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={dealId}
                        onChange={(event) => setDealId(event.target.value)}
                        placeholder="Deal, enquiry or transaction reference"
                        className={FORM_FIELD_CLASS}
                      />
                    )}
                    <span className="mt-1 block text-[10px] text-zinc-500 dark:text-zinc-400">
                      {selectedBooking
                        ? `${selectedBooking.nights} nights · ${selectedBooking.guestName}`
                        : 'Link an existing record instead of retyping its details.'}
                    </span>
                  </label>
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200 p-4 dark:border-white/[0.08]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      <Landmark className="h-3.5 w-3.5" />
                      Property owner / principal
                    </div>
                    <p className="mt-3 text-sm font-semibold text-zinc-950 dark:text-white">
                      {selectedProperty?.owner.fullName || copyText('workspace.selectAProperty')}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {selectedProperty?.owner.email || 'The owner record comes from the property.'}
                    </p>
                    <p className="mt-3 text-[10px] font-medium uppercase tracking-[0.06em] text-emerald-700 dark:text-emerald-300">
                      {selectedType.signatureRoles[0] || 'Principal signatory'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200 p-4 dark:border-white/[0.08]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      <UserRound className="h-3.5 w-3.5" />
                      {copyText('operations.counterparty')}
                    </div>
                    <select
                      value={clientId}
                      onChange={(event) => setClientId(event.target.value)}
                      className={FORM_FIELD_CLASS}
                    >
                      <option value="">Select tenant, buyer or guest</option>
                      {clientOptions.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.fullName || client.email}
                        </option>
                      ))}
                    </select>
                    <p className="mt-3 text-[10px] font-medium uppercase tracking-[0.06em] text-emerald-700 dark:text-emerald-300">
                      {selectedType.signatureRoles[1] || 'Counterparty signatory'}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/40">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                    <div>
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                        Agent signing authority
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-zinc-600 dark:text-zinc-300">
                        You are recorded as the creator and facilitator. You will not be added as
                        a signatory unless you add yourself as an expressly authorised
                        representative below.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Additional authorised signatory
                      </h3>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Optional. Add a guarantor, co-owner or representative with authority.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_150px_auto] sm:items-end">
                    <label>
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                        {copyText('common.fullName')}
                      </span>
                      <input
                        value={extraSignatoryName}
                        onChange={(event) => setExtraSignatoryName(event.target.value)}
                        placeholder="Name on document"
                        className={FORM_FIELD_CLASS}
                      />
                    </label>
                    <label>
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                        {copyText('common.email')}
                      </span>
                      <input
                        type="email"
                        value={extraSignatoryEmail}
                        onChange={(event) => setExtraSignatoryEmail(event.target.value)}
                        placeholder="PropatiBox account email"
                        className={FORM_FIELD_CLASS}
                      />
                    </label>
                    <label>
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                        {copyText('common.role')}
                      </span>
                      <select
                        value={extraSignatoryRole}
                        onChange={(event) => setExtraSignatoryRole(event.target.value)}
                        className={FORM_FIELD_CLASS}
                      >
                        <option>Guarantor</option>
                        <option>Co-owner</option>
                        <option>Authorised representative</option>
                        <option>Property manager</option>
                        <option>Witness</option>
                      </select>
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
                      onClick={addExtraSignatory}
                      disabled={!extraSignatoryName.trim()||!extraSignatoryEmail.trim()}
                    >
                      <Plus className="h-4 w-4" />
                      {copyText('workspace.add')}
                    </Button>
                  </div>
                  {extraSignatories.length ? (
                    <div className="mt-3 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-white/[0.08] dark:border-white/[0.08]">
                      {extraSignatories.map((signatory, index) => (
                        <div
                          key={`${signatory.name}-${index}`}
                          className="flex items-center gap-3 px-3 py-2.5"
                        >
                          <span className="grid h-7 w-7 place-items-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {index + 3}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                              {signatory.name}
                            </p>
                            <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                              {signatory.role}
                              {signatory.email ? ` · ${signatory.email}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setExtraSignatories((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index)
                              )
                            }
                            className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-800"
                            aria-label={copyText('workflow.remove', { value: signatory.name })}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-2 dark:border-white/[0.08]">
                  {(['parallel', 'sequential'] as const).map((modeOption) => (
                    <label
                      key={modeOption}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                        signatureMode === modeOption
                          ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                          : 'border-zinc-200 dark:border-white/[0.08]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="signature-mode"
                        checked={signatureMode === modeOption}
                        onChange={() => setSignatureMode(modeOption)}
                        className="mt-0.5 h-4 w-4 accent-emerald-600"
                      />
                      <span>
                        <span className="block text-xs font-semibold capitalize text-zinc-900 dark:text-white">
                          {modeOption} signing
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500 dark:text-zinc-400">
                          {modeOption === 'parallel'
                            ? 'Invite all required parties at the same time.'
                            : 'Invite each signatory after the prior signature completes.'}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {step === 5 ? (
              <div className="space-y-5">
                <label className="block">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Agreement title
                  </span>
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className={FORM_FIELD_CLASS}
                    placeholder={`${selectedType.label} · ${selectedProperty?.title || 'Property'}`}
                  />
                </label>

                {creationMethod === 'upload' && sourceDocument ? (
                  <div className="grid overflow-hidden rounded-xl border border-zinc-200 lg:grid-cols-[minmax(0,0.95fr)_minmax(380px,1.05fr)] dark:border-white/[0.08]">
                    <div className="border-b border-zinc-200 bg-zinc-50 dark:border-white/[0.08] dark:bg-zinc-950/50 lg:border-b-0 lg:border-r">
                      <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 px-3 py-2 dark:border-white/[0.08]">
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-zinc-600 dark:text-zinc-300"
                          onClick={() => setPreviewPage((page) => Math.max(1, page - 1))}
                          disabled={previewPage <= 1}
                          aria-label={copyText('common.previousPage')}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="min-w-12 text-center text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                          {copyText('common.page')} {previewPage}
                        </span>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-zinc-600 dark:text-zinc-300"
                          onClick={() => setPreviewPage((page) => page + 1)}
                          aria-label={copyText('common.nextPage')}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-white/10" />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-zinc-600 dark:text-zinc-300"
                          onClick={() => setPreviewZoom((zoom) => Math.max(60, zoom - 10))}
                          aria-label="Zoom out"
                        >
                          <ZoomOut className="h-3.5 w-3.5" />
                        </Button>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {previewZoom}%
                        </span>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-zinc-600 dark:text-zinc-300"
                          onClick={() => setPreviewZoom((zoom) => Math.min(160, zoom + 10))}
                          aria-label="Zoom in"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                        </Button>
                        <a
                          href={sourceDocument.url}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Original
                        </a>
                      </div>
                      <div className="h-[540px] overflow-auto p-3">
                        {sourceDocument.mimeType === 'application/pdf' ||
                        localPreviewUrl ||
                        /\.pdf($|\?)/i.test(sourceDocument.name) ? (
                          <iframe
                            key={previewUrl}
                            src={previewUrl}
                            title={`Original document: ${sourceDocument.name}`}
                            className="h-full min-h-[510px] w-full rounded-md border-0 bg-white"
                            style={{ zoom: previewZoom / 100 }}
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center text-center">
                            <FileText className="h-10 w-10 text-zinc-300 dark:text-zinc-600" />
                            <p className="mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                              Preview not available in this browser
                            </p>
                            <p className="mt-1 max-w-xs text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                              Open the original DOC or DOCX file and compare it with the extracted
                              information.
                            </p>
                            <a
                              href={sourceDocument.url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                            >
                              Open original <ArrowRight className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="border-b border-zinc-200 px-4 py-3 dark:border-white/[0.08]">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                              Extracted information
                            </p>
                            <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                              Compare every field with the original. The file cannot be changed by
                              corrections.
                            </p>
                          </div>
                          <span className="rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-medium capitalize text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {extraction?.mode ?? 'manual'}
                          </span>
                        </div>
                      </div>
                      <div className="max-h-[540px] divide-y divide-zinc-100 overflow-y-auto dark:divide-white/[0.06]">
                        {Object.entries(EXTRACTION_LABELS).map(([fieldId, label]) => {
                          const value =
                            extraction?.fields[fieldId] ||
                            details[fieldId] ||
                            '';
                          const confidence = extraction?.confidence[fieldId] || 0;
                          const corrected = correctedFields.includes(fieldId);
                          const verified = verifiedFields.includes(fieldId);
                          return (
                            <div key={fieldId} className="px-4 py-3">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`extract-${fieldId}`}
                                  className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
                                >
                                  {label}
                                </label>
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                                    verified
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
                                      : corrected
                                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/10 dark:text-sky-200'
                                        : confidence >= 0.72
                                          ? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200'
                                  }`}
                                >
                                  {verified
                                    ? 'Checked'
                                    : corrected
                                      ? 'Corrected'
                                      : confidence
                                        ? `${Math.round(confidence * 100)}%`
                                        : copyText('operations.needsReview')}
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-start gap-1.5">
                                <textarea
                                  id={`extract-${fieldId}`}
                                  rows={1}
                                  value={value}
                                  onChange={(event) => {
                                    const nextValue = event.target.value;
                                    setExtraction((current) =>
                                      current
                                        ? {
                                            ...current,
                                            fields: {
                                              ...current.fields,
                                              [fieldId]: nextValue,
                                            },
                                          }
                                        : current
                                    );
                                    updateDetail(fieldId, nextValue);
                                  }}
                                  placeholder="Not detected — enter from the original"
                                  className="min-h-8 flex-1 resize-y rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs leading-5 text-zinc-900 outline-none placeholder:text-zinc-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-950 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVerifiedFields((current) =>
                                      current.includes(fieldId)
                                        ? current.filter((field) => field !== fieldId)
                                        : [...current, fieldId]
                                    )
                                  }
                                  className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border transition-colors ${
                                    verified
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                                      : 'border-zinc-200 text-zinc-400 hover:border-emerald-300 hover:text-emerald-700 dark:border-white/[0.08] dark:hover:border-emerald-500/30 dark:hover:text-emerald-300'
                                  }`}
                                  aria-label={`Mark ${label} as checked against the original`}
                                  title="Mark as checked against the original"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}

                {creationMethod === 'upload' && extraction ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 dark:border-amber-500/20 dark:bg-amber-500/10">
                    <div className="flex items-start gap-2.5">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                      <div className="text-[11px] leading-5 text-amber-900 dark:text-amber-100">
                        <p className="font-semibold">
                          Extracted content requires human review.
                        </p>
                        <p className="mt-0.5">
                          {extraction.providerMessage ||
                            'OCR is not legal review, document authentication, or signature verification.'}
                        </p>
                        {extraction.warnings.length ? (
                          <p className="mt-1">
                            {extraction.warnings.slice(0, 2).join(' ')}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Agreement terms
                      </h3>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Only the fields relevant to {selectedType.label.toLowerCase()} are shown.
                      </p>
                    </div>
                    {!requiredDetailsComplete ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                        <AlertCircle className="h-3 w-3" />
                        Required fields missing
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {selectedType.fields.map((field) => (
                      <DetailField
                        key={field.id}
                        field={field}
                        value={details[field.id] ?? ''}
                        onChange={(value) => updateDetail(field.id, value)}
                      />
                    ))}
                    <label className="sm:col-span-2">
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {copyText('workflow.clauses')}
                        <span className="ml-1 font-normal text-zinc-400">{copyText('common.optional')}</span>
                      </span>
                      <Textarea
                        value={details.specialClauses || ''}
                        onChange={(event) => updateDetail('specialClauses', event.target.value)}
                        placeholder="Add clauses that apply specifically to this agreement."
                        className="mt-1.5 min-h-24"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {copyText('workflow.supporting')}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Identification, payment evidence, property records or signed appendices.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
                      onClick={() => supportingInputRef.current?.click()}
                      disabled={Boolean(supportingUploading)}
                    >
                      {supportingUploading ? (
                        <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Paperclip className="h-4 w-4" />
                      )}
                      Attach file
                    </Button>
                    <input
                      ref={supportingInputRef}
                      type="file"
                      multiple
                      className="sr-only"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
                      onChange={(event) => {
                        Array.from(event.target.files ?? []).forEach(uploadSupporting);
                        event.target.value = '';
                      }}
                    />
                  </div>
                  {supportingDocuments.length ? (
                    <div className="mt-3 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-white/[0.08] dark:border-white/[0.08]">
                      {supportingDocuments.map((item, index) => (
                        <div
                          key={`${item.document.id}-${index}`}
                          className="flex items-center gap-3 px-3 py-2.5"
                        >
                          <FileText className="h-4 w-4 shrink-0 text-zinc-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                              {item.document.name}
                            </p>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              {fileSize(item.document.sizeBytes)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSupportingDocuments((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index)
                              )
                            }
                            className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-rose-600 dark:hover:bg-zinc-800"
                            aria-label={copyText('workflow.remove', { value: item.document.name })}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-lg border border-dashed border-zinc-200 px-4 py-5 text-center text-[11px] text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                      No supporting files attached.
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {step === 6 ? (
              <div className="space-y-5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-emerald-700 ring-1 ring-emerald-200 dark:bg-zinc-900 dark:text-emerald-300 dark:ring-emerald-500/20">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                        {selectedType.approvalRoute === 'none'
                          ? 'Ready to issue within your mandate'
                          : `Route: ${selectedType.approvalRoute} approval required`}
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-emerald-800 dark:text-emerald-200">
                        {selectedType.approvalRoute === 'legal'
                          ? 'The document cannot be issued until the required legal review is recorded.'
                          : selectedType.approvalRoute === 'owner'
                            ? 'The property owner must approve before signatures are invited.'
                            : selectedType.approvalRoute === 'company'
                              ? 'Company management must approve the commercial terms.'
                              : selectedType.approvalRoute === 'review'
                                ? 'An authorised reviewer must complete the review before issue.'
                                : 'You may issue this supporting document within the property mandate, subject to server permission checks.'}
                      </p>
                    </div>
                  </div>
                </div>

                <ReviewSection
                  title={copyText('common.document')}
                  onEdit={() => setStep(1)}
                  rows={[
                    ['Type', selectedType.label],
                    ['Title', title],
                    ['Family', findCategory(selectedType.category)?.label || selectedType.category],
                    ['Classification', selectedType.classification],
                    ['Creation method', creationMethod === 'upload' ? 'Uploaded document' : 'Platform template'],
                    ...(sourceDocument ? [['Original file', sourceDocument.name] as [string, string]] : []),
                  ]}
                />
                <ReviewSection
                  title="Property & transaction"
                  onEdit={() => setStep(3)}
                  rows={[
                    ['Property', selectedProperty?.title || '—'],
                    ['Address', formatAddress(selectedProperty)],
                    ['Transaction', selectedType.transactionType.replace(/_/g, ' ')],
                    ['Deal / booking', bookingId || dealId || 'Not linked'],
                  ]}
                />
                <ReviewSection
                  title="Contracting parties"
                  onEdit={() => setStep(4)}
                  rows={[
                    [selectedType.signatureRoles[0] || 'Property owner', selectedProperty?.owner.fullName || '—'],
                    [selectedType.signatureRoles[1] || 'Counterparty', selectedClient?.fullName || selectedClient?.email || '—'],
                    ...extraSignatories.map((signatory) => [
                      signatory.role,
                      `${signatory.name}${signatory.email ? ` · ${signatory.email}` : ''}`,
                    ] as [string, string]),
                    ['Agent role', 'Creator / facilitator — not an automatic signatory'],
                    ['Signing order', `${signatureMode} signing`],
                  ]}
                />
                <ReviewSection
                  title="Key terms"
                  onEdit={() => setStep(5)}
                  rows={[
                    ['Commencement', details.commencementDate || details.checkIn || details.recordDate || '—'],
                    ['Expiration', details.expirationDate || details.checkOut || details.completionDate || '—'],
                    [
                      selectedType.category === 'sales' ? 'Purchase amount' : 'Rent / booking amount',
                      Number(
                        details.purchasePrice ||
                          details.rentAmount ||
                          details.nightlyRate ||
                          0
                      ).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' }),
                    ],
                    ['Payment frequency', details.rentPeriod || (selectedType.category === 'short_let' ? 'Nightly' : 'Monthly')],
                    ['Supporting files', String(supportingDocuments.length)],
                  ]}
                />

                {creationMethod === 'upload' && extraction ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]">
                      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                        Extraction source
                      </p>
                      <p className="mt-1 text-sm font-semibold capitalize text-zinc-900 dark:text-white">
                        {extraction.mode}
                      </p>
                    </div>
                    <div className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]">
                      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                        Fields corrected
                      </p>
                      <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">
                        {correctedFields.length}
                      </p>
                    </div>
                    <div className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]">
                      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                        Checked vs original
                      </p>
                      <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">
                        {verifiedFields.length}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="rounded-lg border border-zinc-200 p-4 dark:border-white/[0.08]">
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
                    <p className="text-[11px] leading-5 text-zinc-600 dark:text-zinc-300">
                      Saving does not authenticate the document or verify signatures. Electronic
                      signature use remains subject to the governing law and any prescribed
                      execution method for this document.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-zinc-200 bg-zinc-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08] dark:bg-zinc-800/30">
            <Button
              type="button"
              variant="outline"
              className="border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
              onClick={step === 1 ? () => router.push('/dashboard/agent/agreements') : previousStep}
            >
              <ArrowLeft className="h-4 w-4" />
              {step === 1 ? copyText('common.cancel') : copyText('common.back')}
            </Button>
            {step < 6 ? (
              <Button type="button" onClick={nextStep} disabled={uploading}>
                {uploading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : null}
                {copyText('common.continue')}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
                  onClick={() => void saveAgreement(false)}
                  disabled={Boolean(saving)}
                >
                  {saving === 'draft' ? (
                    <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  {copyText('common.saveDraft')}
                </Button>
                <Button
                  type="button"
                  onClick={() => void saveAgreement(true)}
                  disabled={Boolean(saving)}
                >
                  {saving === 'review' ? (
                    <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Save & submit
                </Button>
              </div>
            )}
          </div>
        </section>

        <aside className="hidden self-start 2xl:sticky 2xl:top-20 2xl:block">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-xs font-semibold text-zinc-900 dark:text-white">
                Agreement context
              </h2>
            </div>
            <dl className="mt-4 space-y-3 text-xs">
              <ContextRow label={copyText('common.type')} value={selectedType.label} />
              <ContextRow
                label={copyText('common.property')}
                value={selectedProperty?.title || 'Not selected'}
              />
              <ContextRow
                label={copyText('operations.counterparty')}
                value={selectedClient?.fullName || selectedClient?.email || 'Not assigned'}
              />
              <ContextRow
                label={copyText('common.owner')}
                value={selectedProperty?.owner.fullName || 'From property record'}
              />
              <ContextRow
                label="Approval"
                value={
                  selectedType.approvalRoute === 'none'
                    ? 'Within mandate'
                    : `${selectedType.approvalRoute} approval`
                }
              />
              <ContextRow
                label={copyText('workflow.signatures')}
                value={`${selectedType.signatureRoles.length + extraSignatories.length} expected`}
              />
            </dl>
          </div>

          <div className="mt-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <h2 className="text-xs font-semibold text-zinc-900 dark:text-white">
                Permission boundary
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-[10px] leading-4 text-zinc-600 dark:text-zinc-300">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                Creating or uploading does not grant approval or issue authority.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                Mandatory approval routes cannot be skipped by the creator.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                Agents sign only when expressly added as representatives.
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function MethodChoice({
  selected,
  icon,
  title,
  description,
  points,
  onClick,
}: {
  selected: boolean;
  icon: React.ReactNode;
  title: string;
  description: string;
  points: string[];
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex h-full flex-col rounded-xl border p-4 text-left transition-colors ${
        selected
          ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
          : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/[0.08] dark:hover:border-white/15 dark:hover:bg-zinc-800/40'
      }`}
    >
      <span
        className={`grid h-9 w-9 place-items-center rounded-lg ${
          selected
            ? 'bg-emerald-600 text-white'
            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
        }`}
      >
        {icon}
      </span>
      {selected ? (
        <CheckCircle2 className="absolute right-4 top-4 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
      ) : null}
      <span className="mt-3 text-sm font-semibold text-zinc-950 dark:text-white">{title}</span>
      <span className="mt-1 text-[11px] leading-5 text-zinc-600 dark:text-zinc-400">
        {description}
      </span>
      <span className="mt-3 space-y-1.5">
        {points.map((point) => (
          <span
            key={point}
            className="flex items-center gap-1.5 text-[10px] text-zinc-500 dark:text-zinc-400"
          >
            <Check className="h-3 w-3 text-emerald-600" />
            {point}
          </span>
        ))}
      </span>
    </button>
  );
}

function DetailField({
  field,
  value,
  onChange,
}: {
  field: AgreementDetailField;
  value: string;
  onChange: (value: string) => void;
}) {
  const multiline = field.kind === 'textarea';
  return (
    <label className={multiline ? 'sm:col-span-2' : undefined}>
      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
        {field.label}
        {field.required ? <span className="ml-0.5 text-rose-600 dark:text-rose-400">*</span> : null}
      </span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          rows={3}
          className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none placeholder:text-zinc-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.10] dark:bg-zinc-950 dark:text-white"
        />
      ) : (
        <input
          type={field.kind === 'number' ? 'number' : field.kind || 'text'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          className={FORM_FIELD_CLASS}
        />
      )}
      {field.help ? (
        <span className="mt-1 block text-[10px] text-zinc-500 dark:text-zinc-400">
          {field.help}
        </span>
      ) : null}
    </label>
  );
}

function ReviewSection({
  title,
  rows,
  onEdit,
}: {
  title: string;
  rows: Array<[string, string]>;
  onEdit: () => void;
}) {
  const copyText = useTranslations();

  return (
    <section className="border-t border-zinc-200 pt-4 first:border-t-0 first:pt-0 dark:border-white/[0.08]">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">{title}</h3>
        <button
          type="button"
          onClick={onEdit}
          className="text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
        >
          {copyText('common.edit')}
        </button>
      </div>
      <dl className="mt-2.5 divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
        {rows.map(([label, value]) => (
          <div key={`${label}-${value}`} className="grid gap-1 px-3 py-2.5 sm:grid-cols-[160px_1fr]">
            <dt className="text-[11px] text-zinc-500 dark:text-zinc-400">{label}</dt>
            <dd className="text-[12px] font-medium capitalize text-zinc-800 dark:text-zinc-200">
              {value || '—'}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ContextRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-medium uppercase tracking-[0.05em] text-zinc-500 dark:text-zinc-400">
        {label}
      </dt>
      <dd className="mt-0.5 line-clamp-2 font-medium text-zinc-800 dark:text-zinc-200">{value}</dd>
    </div>
  );
}
