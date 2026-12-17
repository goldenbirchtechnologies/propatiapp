'use client';

import type { AgreementExtractionResult } from '@/lib/agreements/document-intelligence';
import { useTranslations } from 'next-intl';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PageHead, s } from '../../_portfolio/Workspace';
import ui from '../../_workspace.module.css';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  FilePenLine,
  FileText,
  Loader2,
  Search,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  SuccessDialog,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useCreateAgreement } from '@/hooks/useAgreements';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { cn } from '@/lib/utils';

type Listing = {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  price: number;
  listingType: string;
};
type Template = {
  id: string;
  name: string;
  version: number;
  propertyType: string | null;
  tenancyType: string | null;
  language: string;
  effectiveDate: string | null;
  jurisdiction: { name?: string } | null;
};
type FormState = {
  source: 'template' | 'upload';
  listingId: string;
  tenantId: string;
  type: 'rental' | 'sale' | 'short_let' | 'share';
  templateId: string;
  startDate: string;
  endDate: string;
  rentAmount: string;
  rentPeriod: 'monthly' | 'quarterly' | 'annually';
  cautionDeposit: string;
  serviceCharge: string;
  noticePeriodDays: string;
  specialClauses: string;
  jurisdictionState: string;
};

const initialForm: FormState = {
  source: 'template',
  listingId: '',
  tenantId: '',
  type: 'rental',
  templateId: '',
  startDate: '',
  endDate: '',
  rentAmount: '',
  rentPeriod: 'annually',
  cautionDeposit: '',
  serviceCharge: '',
  noticePeriodDays: '30',
  specialClauses: '',
  jurisdictionState: '',
};
const steps = [
  { label: 'Property & parties', note: 'Source, property, tenant' },
  { label: 'Terms & pricing', note: 'Rent, dates, clauses' },
  { label: 'Review & execution', note: 'Validate before signing' },
];
function money(value: string | number) {
  const n = Number(value);
  return n ? `₦${n.toLocaleString('en-NG')}` : '—';
}
function dateLabel(value: string) {
  return value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('en-NG', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';
}
function toIso(value: string) {
  return value ? new Date(`${value}T12:00:00`).toISOString() : '';
}

export default function NewAgreementPage() {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const createAgreement = useCreateAgreement();
  const [step, setStep] = useState(1);
  const stepRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (stepRef.current && stepRef.current.getBoundingClientRect().top < 68)
      stepRef.current.scrollIntoView({ block: 'start' });
  }, [step]);
  const [extraction,setExtraction]=useState<AgreementExtractionResult|null>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [listings, setListings] = useState<Listing[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [query, setQuery] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [uploaded, setUploaded] = useState<
    | { name: string; size: number; status: 'uploading' }
    | { name: string; size: number; status: 'uploaded'; id: string; url: string }
    | null
  >(null);
  const [errorDialog, setErrorDialog] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{ id: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const selectedListing = listings.find((item) => item.id === form.listingId);
  const selectedTemplate = templates.find((item) => item.id === form.templateId);
  const visibleTemplates = templates.filter((item) =>
    `${item.name} ${item.propertyType ?? ''} ${item.tenancyType ?? ''}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const total =
    Number(form.rentAmount || 0) +
    Number(form.cautionDeposit || 0) +
    Number(form.serviceCharge || 0);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/listings?ownerId=me&limit=50', { cache: 'no-store' }).then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      }),
      fetch('/api/agreement-templates', { cache: 'no-store' }).then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      }),
    ])
      .then(([listingJson, templateJson]) => {
        if (!active) return;
        const rows = Array.isArray(listingJson?.listings) ? listingJson.listings : [];
        setListings(
          rows.map((item: Record<string, unknown>) => ({
            id: String(item.id),
            title: String(item.title ?? 'Untitled property'),
            address: String(item.address ?? ''),
            area: String(item.area ?? ''),
            state: String(item.state ?? ''),
            price: Number(item.price ?? 0),
            listingType: String(item.listingType ?? ''),
          })),
        );
        setTemplates([{id:'builtin',name:'PropatiBox standard agreement',version:1,propertyType:null,tenancyType:null,language:'en',effectiveDate:null,jurisdiction:null},...(Array.isArray(templateJson?.templates) ? templateJson.templates : [])]);
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const canContinue = useMemo(() => {
    if (step === 1)
      return Boolean(
        form.listingId &&
        form.tenantId.trim() &&
        (form.source === 'upload' ? uploaded?.status === 'uploaded' : form.templateId),
      );
    if (step === 2)
      return Boolean(
        form.startDate &&
        form.endDate &&
        form.rentAmount &&
        Number(form.rentAmount) >= 0 &&
        Number(form.serviceCharge) >= 0 &&
        Number(form.cautionDeposit) >= 0 &&
        Number.isInteger(Number(form.noticePeriodDays || 30)) &&
        Number(form.noticePeriodDays || 30) > 0 &&
        new Date(form.endDate) > new Date(form.startDate),
      );
    return true;
  }, [form, step, uploaded]);
  const handleFile = async (file?: File) => {
    if (!file || uploaded?.status === 'uploading') return;
    if (fileRef.current) fileRef.current.value = '';
    if (
      ![
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].includes(file.type) ||
      !file.size ||
      file.size > 10 * 1024 * 1024
    ) {
      toast({ title: 'Choose a PDF or DOCX under 10 MB', variant: 'destructive' });
      return;
    }
    setUploaded({ name: file.name, size: file.size, status: 'uploading' });
    const body = new FormData();
    body.append('file', file);
    body.append('type', 'agreement');
    try {
      const response = await fetch('/api/agreements/upload', { method: 'POST', body });
      const result = await response.json();
      if (!response.ok || !result.document?.id || !result.document?.url)
        throw new Error(result.error || copyText('workflow.uploadFailed'));
      setUploaded({
        name: file.name,
        size: file.size,
        status: 'uploaded',
        id: result.document.id,
        url: result.document.url,
      });
      const suggestions:AgreementExtractionResult|null=result.extraction;
      setExtraction(suggestions);
      if(suggestions){
        const fields=suggestions.fields;
        setForm(current=>({...current,
          startDate:current.startDate||fields.commencementDate||'',
          endDate:current.endDate||fields.expirationDate||'',
          rentAmount:current.rentAmount||fields.amount||'',
          rentPeriod:!current.rentAmount&&fields.rentPeriod?fields.rentPeriod as FormState['rentPeriod']:current.rentPeriod,
          cautionDeposit:current.cautionDeposit||fields.securityDeposit||'',
        }));
      }
      toast({ title: 'Agreement uploaded', description: 'The file is ready for review.' });
    } catch (error) {
      setUploaded(null);
      toast({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : 'We could not store this document.',
        variant: 'destructive',
      });
    }
  };
  const submit = async () => {
    try {
      const result = await createAgreement.mutateAsync({
        listingId: form.listingId,
        tenantId: form.tenantId.trim(),
        creationMethod: form.source,
        ...(form.source === 'upload' && uploaded?.status === 'uploaded'
          ? {
              sourceDocumentId: uploaded.id,
              extraction:extraction??undefined,
              sourceDocumentUrl: uploaded.url,
              sourceDocumentName: uploaded.name,
            }
          : {}),
        type: form.type,
        startDate: toIso(form.startDate),
        endDate: toIso(form.endDate),
        rentAmount: Number(form.rentAmount),
        rentPeriod: form.rentPeriod,
        cautionDeposit: form.cautionDeposit ? Number(form.cautionDeposit) : undefined,
        serviceCharge: form.serviceCharge ? Number(form.serviceCharge) : undefined,
        noticePeriodDays: Number(form.noticePeriodDays || 30),
        specialClauses: form.specialClauses || undefined,
        jurisdictionState: form.jurisdictionState || selectedListing?.state || undefined,
        templateVars: {
          source: form.source,
          templateId: form.source === 'template' && form.templateId!=='builtin' ? form.templateId : '',
          templateVersion:
            form.source === 'template' && selectedTemplate ? String(selectedTemplate.version) : '',
          uploadedFile: form.source === 'upload' ? uploaded?.name : '',
        },
      });
      setSuccessDialog({ id: result.data?.id ?? result.id });
    } catch (error) {
      setErrorDialog(
        error instanceof Error ? error.message : 'Check the required fields and try again.',
      );
    }
  };

  return (
    <DashboardShell navigation={LANDLORD_NAVIGATION} userRole="landlord" userName="Landlord">
      <main className={s.workspace + ' ' + ui.formPage}>
        <PageHead
          title="Create new agreement"
          description="Choose a document, enter the terms and review your draft."
          actions={
            <button className={s.btn} onClick={() => router.push('/dashboard/landlord/agreements')}>
              <ArrowLeft size={16} />
              {copyText('operations.allAgreements')}
            </button>
          }
        />
        {loadError && (
          <p role="alert">
            Could not load properties or templates.{' '}
            <button className={s.link} onClick={() => window.location.reload()}>
              {copyText('common.tryAgain')}
            </button>
          </p>
        )}
        <nav
          ref={stepRef}
          style={{ scrollMarginTop: '5rem' }}
          aria-label={copyText('operations.agreementCreationSteps')}
          className={ui.stepper}
        >
          {steps.map((item, index) => (
            <button
              key={item.label}
              aria-current={index + 1 === step ? 'step' : undefined}
              disabled={index + 1 > step || createAgreement.isPending}
              onClick={() => setStep(index + 1)}
            >
              <span>{index + 1 < step ? <Check size={16} /> : index + 1}</span>
              <span>
                {item.label}
                <small>{item.note}</small>
              </span>
            </button>
          ))}
        </nav>
        <div className={ui.builder}>
          <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--paper)]">
            {step === 1 && (
              <div className="space-y-5 p-4 sm:p-6">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                    Property and parties
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Choose a source for this agreement.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    aria-pressed={form.source === 'template'}
                    onClick={() => set('source', 'template')}
                    className={cn(
                      'rounded-lg border p-4 text-left',
                      form.source === 'template'
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/10'
                        : 'border-zinc-200 dark:border-zinc-800',
                    )}
                  >
                    <FileCheck2 className="mb-3 h-5 w-5 text-emerald-600" />
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-white">
                      PropatiBox legal template
                    </span>
                    <span className="mt-1 block text-xs text-zinc-500">
                      Use an approved, versioned template from the library.
                    </span>
                  </button>
                  <button
                    aria-pressed={form.source === 'upload'}
                    onClick={() => set('source', 'upload')}
                    className={cn(
                      'rounded-lg border p-4 text-left',
                      form.source === 'upload'
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/10'
                        : 'border-zinc-200 dark:border-zinc-800',
                    )}
                  >
                    <UploadCloud className="mb-3 h-5 w-5 text-emerald-600" />
                    <span className="block text-sm font-semibold text-zinc-900 dark:text-white">
                      {copyText('operations.uploadExistingAgreement')}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-500">
                      PDF or DOCX, up to 10 MB. Enter the terms in the next step.
                    </span>
                  </button>
                </div>
                {form.source === 'template' ? (
                  <button
                    onClick={() => setTemplateOpen(true)}
                    className="flex w-full items-center justify-between rounded-lg border border-dashed border-zinc-300 p-4 text-left hover:border-emerald-500 dark:border-zinc-700"
                  >
                    <span className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-zinc-500" />
                      <span>
                        <span className="block text-sm font-medium text-zinc-900 dark:text-white">
                          {selectedTemplate ? selectedTemplate.name : 'Choose an approved template'}
                        </span>
                        <span className="block text-xs text-zinc-500">
                          {selectedTemplate
                            ? `Version ${selectedTemplate.version} · ${selectedTemplate.jurisdiction?.name ?? 'Jurisdiction not specified'}`
                            : 'Browse the template library'}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-zinc-400" />
                  </button>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label="Choose an agreement document"
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        fileRef.current?.click();
                      }
                    }}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      void handleFile(event.dataTransfer.files[0]);
                    }}
                    className="cursor-pointer rounded-lg border border-dashed border-zinc-300 p-6 text-center hover:border-emerald-500 dark:border-zinc-700"
                  >
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/pdf,.docx"
                      hidden
                      onChange={(event) => void handleFile(event.target.files?.[0])}
                    />
                    {uploaded ? (
                      <div className="flex items-center justify-center gap-3 text-left">
                        <FileText className="h-7 w-7 text-emerald-600" />
                        <span>
                          <span className="block text-sm font-medium text-zinc-900 dark:text-white">
                            {uploaded.name}
                          </span>
                          <span className="block text-xs text-zinc-500">
                            {(uploaded.size / 1024 / 1024).toFixed(1)} MB ·{' '}
                            {uploaded.status === 'uploading' ? copyText('workspace.uploading') : 'Stored for review'}
                          </span>
                        </span>
                        <button
                          disabled={uploaded.status === 'uploading'}
                          aria-label="Remove upload"
                          onClick={(event) => {
                            event.stopPropagation();
                            setUploaded(null);
                          }}
                        >
                          <X className="h-4 w-4 text-zinc-400" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <UploadCloud className="mx-auto mb-2 h-7 w-7 text-zinc-400" />
                        <p className="text-sm font-medium text-zinc-900 dark:text-white">
                          Drop a PDF or DOCX here
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">or browse from your device</p>
                      </>
                    )}
                  </div>
                )}
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="listingId">{copyText('operations.managedProperty')}</Label>
                    <select
                      id="listingId"
                      value={form.listingId}
                      onChange={(event) => {
                        const id = event.target.value;
                        const kind = listings.find((listing) => listing.id === id)?.listingType;
                        setForm((current) => ({
                          ...current,
                          listingId: id,
                          type:
                            kind === 'short_let'
                              ? 'short_let'
                              : kind === 'sale'
                                ? 'sale'
                                : 'rental',
                        }));
                      }}
                      className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                    >
                      <option value="">
                        {loading ? copyText('discovery.loadingProperties') : copyText('workspace.selectAProperty')}
                      </option>
                      {listings.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title} · {[item.area, item.state].filter(Boolean).join(', ')}
                        </option>
                      ))}
                    </select>
                    {!loading && !listings.length && (
                      <p className="text-xs text-amber-600">
                        No eligible properties were found for this account.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tenantId">Tenant user ID or email</Label>
                    <Input
                      id="tenantId"
                      value={form.tenantId}
                      onChange={(event) => set('tenantId', event.target.value)}
                      placeholder="Existing tenant record"
                    />
                    <p className="text-xs text-zinc-500">
                      Use the ID or email of an existing tenant account.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="type">Agreement classification</Label>
                    <select
                      id="type"
                      value={form.type}
                      onChange={(event) => set('type', event.target.value as FormState['type'])}
                      className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                    >
                      <option value="rental">
                        {selectedListing?.listingType === 'commercial'
                          ? 'Commercial / corporate lease'
                          : 'Standard residential tenancy'}
                      </option>
                      {selectedListing?.listingType === 'sale' && (
                        <option value="sale">{copyText('workflow.sale')}</option>
                      )}
                      <option value="short_let">Serviced or short-let accommodation</option>
                      <option value="share">Shared accommodation</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="space-y-5 p-4 sm:p-6">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                    Terms and pricing
                  </h2>
                  {form.source==='upload'&&uploaded?.status==='uploaded'&&<div className="my-3 space-y-2 rounded-lg border p-3 text-sm">
                    <strong>Review extracted terms</strong>
                    <p>{extraction?.providerMessage||'Enter and verify the terms manually.'}</p>
                    {extraction?.fields.amount&&<p>Detected amount · NGN {extraction.fields.amount} {extraction.fields.rentPeriod}</p>}
                    <a href={uploaded.url} target="_blank" rel="noreferrer" className="font-semibold text-primary underline">Open original agreement</a>
                  </div>}
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Enter the agreed rent, dates and any additional charges.
                  </p>
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="startDate">{copyText('operations.commencementDate')}</Label>
                    <Input
                      id="startDate"
                      type="date"
                      value={form.startDate}
                      onChange={(event) => set('startDate', event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="endDate">{copyText('workspace.expiryDate')}</Label>
                    <Input
                      id="endDate"
                      type="date"
                      value={form.endDate}
                      onChange={(event) => set('endDate', event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rentAmount">Rent amount (NGN)</Label>
                    <Input
                      id="rentAmount"
                      type="number"
                      min="0"
                      value={form.rentAmount}
                      onChange={(event) => set('rentAmount', event.target.value)}
                      placeholder={selectedListing?.price ? String(selectedListing.price) : '0'}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rentPeriod">Payment schedule</Label>
                    <select
                      id="rentPeriod"
                      value={form.rentPeriod}
                      onChange={(event) =>
                        set('rentPeriod', event.target.value as FormState['rentPeriod'])
                      }
                      className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-white"
                    >
                      <option value="monthly">{copyText('common.monthly')}</option>
                      <option value="quarterly">{copyText('operations.quarterly')}</option>
                      <option value="annually">{copyText('operations.annually')}</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cautionDeposit">Caution deposit (NGN)</Label>
                    <Input
                      id="cautionDeposit"
                      type="number"
                      min="0"
                      value={form.cautionDeposit}
                      onChange={(event) => set('cautionDeposit', event.target.value)}
                      placeholder={copyText('common.optional')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="serviceCharge">Service charge (NGN)</Label>
                    <Input
                      id="serviceCharge"
                      type="number"
                      min="0"
                      value={form.serviceCharge}
                      onChange={(event) => set('serviceCharge', event.target.value)}
                      placeholder={copyText('common.optional')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="noticePeriodDays">Notice period (days)</Label>
                    <Input
                      id="noticePeriodDays"
                      type="number"
                      min="1"
                      value={form.noticePeriodDays}
                      onChange={(event) => set('noticePeriodDays', event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="jurisdictionState">{copyText('workflow.jurisdiction')}</Label>
                    <Input
                      id="jurisdictionState"
                      value={form.jurisdictionState}
                      onChange={(event) => set('jurisdictionState', event.target.value)}
                      placeholder={selectedListing?.state || copyText('common.state')}
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="specialClauses">{copyText('workflow.clauses')}</Label>
                    <Textarea
                      id="specialClauses"
                      rows={5}
                      value={form.specialClauses}
                      onChange={(event) => set('specialClauses', event.target.value)}
                      placeholder="Add agreement-specific terms for legal review. Mandatory template clauses remain protected."
                    />
                  </div>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="space-y-5 p-4 sm:p-6">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
                    Review and execution
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Confirm the source and required information before creating the draft. Signing
                    invitations are sent from the agreement workspace.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <ReviewItem
                    label="Document source"
                    value={
                      form.source === 'template'
                        ? (selectedTemplate?.name ?? 'Template not selected')
                        : (uploaded?.name ?? 'No upload')
                    }
                  />
                  <ReviewItem
                    label={copyText('common.property')}
                    value={selectedListing?.title ?? 'Property not selected'}
                  />
                  <ReviewItem label={copyText('navigation.tenant')} value={form.tenantId || 'Tenant not provided'} />
                  <ReviewItem
                    label="Agreement period"
                    value={`${dateLabel(form.startDate)} → ${dateLabel(form.endDate)}`}
                  />
                  <ReviewItem label="Financial commitment" value={money(total)} />
                  <ReviewItem
                    label={copyText('navigation.verification')}
                    value="Not verified — confirmation required before signing"
                    warning
                  />
                </div>
                <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-950">
                  <div className="flex gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500" />
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-white">
                        Execution readiness
                      </p>
                      <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                        Creating a draft notifies the tenant that it is ready for review. You can
                        invite signers after reviewing the document.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <footer className={ui.footer}>
              <Button
                variant="ghost"
                disabled={createAgreement.isPending}
                onClick={() =>
                  step === 1 ? router.push('/dashboard/landlord/agreements') : setStep(step - 1)
                }
              >
                <ArrowLeft size={16} />
                {step === 1 ? copyText('common.cancel') : copyText('common.previous')}
              </Button>
              {!canContinue && (
                <p role="status">
                  {step === 1
                    ? 'Choose a document, property and tenant.'
                    : form.endDate && form.startDate && form.endDate <= form.startDate
                      ? 'Expiry must be after commencement.'
                      : 'Check dates, rent, fees and notice period.'}
                </p>
              )}
              {step < 3 ? (
                <Button
                  specular
                  className={ui.submit}
                  onClick={() => setStep(step + 1)}
                  disabled={!canContinue}
                >
                  {copyText('common.continue')} <ArrowRight size={16} />
                </Button>
              ) : (
                <Button
                  className={ui.submit}
                  onClick={submit}
                  disabled={!canContinue || createAgreement.isPending}
                >
                  {createAgreement.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <CheckCircle2 />
                  )}
                  Create draft
                </Button>
              )}
            </footer>
          </section>
          <aside className={s.panel}>
            <div className={s.panelHead}>
              <h2>
                <FilePenLine size={18} />
                Draft summary
              </h2>
              <small>{copyText('common.step')} {step} of 3</small>
            </div>
            <InfoRow
              icon={<Building2 className="h-4 w-4" />}
              label={copyText('common.property')}
              value={selectedListing?.title ?? 'Not selected'}
            />
            <InfoRow
              icon={<Users className="h-4 w-4" />}
              label={copyText('navigation.tenant')}
              value={form.tenantId || 'Not provided'}
            />
            <InfoRow
              icon={<CalendarDays className="h-4 w-4" />}
              label="Term"
              value={
                form.startDate && form.endDate
                  ? `${dateLabel(form.startDate)} – ${dateLabel(form.endDate)}`
                  : 'Not set'
              }
            />
            <InfoRow
              icon={<FileText className="h-4 w-4" />}
              label={copyText('operations.source')}
              value={
                form.source === 'template'
                  ? (selectedTemplate?.name ?? 'Template pending')
                  : (uploaded?.name ?? 'Upload pending')
              }
            />
            <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Estimated commitment</span>
                <span className="font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {money(total)}
                </span>
              </div>
              <small>Rent plus the deposit and service charge you entered.</small>
            </div>
          </aside>
        </div>
        <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
          <DialogContent className="max-w-2xl p-0">
            <div className="border-b border-zinc-200 p-5 pr-12 dark:border-zinc-800">
              <DialogTitle>Agreement templates</DialogTitle>
              <DialogDescription>
                Choose an active template for your jurisdiction.
              </DialogDescription>
            </div>
            <div className="border-b border-zinc-200 p-4 dark:border-zinc-800">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <Input
                  className="pl-9"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label={copyText('operations.searchTemplates')}
                  placeholder={copyText('operations.searchTemplates')}
                />
              </div>
            </div>
            <div className="max-h-[55vh] space-y-2 overflow-y-auto p-4">
              {visibleTemplates.length ? (
                visibleTemplates.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      set('templateId', item.id);
                      set('source', 'template');
                      setTemplateOpen(false);
                    }}
                    className={cn(
                      'w-full rounded-lg border p-4 text-left hover:border-emerald-500',
                      item.id === form.templateId
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/10'
                        : 'border-zinc-200 dark:border-zinc-800',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span>
                        <span className="block text-sm font-medium text-zinc-950 dark:text-white">
                          {item.name}
                        </span>
                        <span className="mt-1 block text-xs text-zinc-500">
                          Version {item.version} ·{' '}
                          {item.jurisdiction?.name ?? 'Jurisdiction not specified'}
                          {item.tenancyType ? ` · ${item.tenancyType}` : ''}
                        </span>
                      </span>
                      <span className="rounded bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                        {copyText('common.active')}
                      </span>
                    </div>
                  </button>
                ))
              ) : (
                <div className="py-10 text-center text-sm text-zinc-500">
                  {query ? 'No templates match this search.' : 'No active templates are available.'}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
        <AlertDialog
          open={Boolean(errorDialog)}
          onOpenChange={(open) => !open && setErrorDialog(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Could not create agreement</AlertDialogTitle>
              <AlertDialogDescription>
                {errorDialog || 'Check the required fields and try again.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction onClick={() => setErrorDialog(null)}>
                Review agreement
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <SuccessDialog
          open={Boolean(successDialog)}
          onOpenChange={(open) => {
            if (!open) setSuccessDialog(null);
          }}
          onAction={() => {
            if (successDialog) router.push(`/dashboard/landlord/agreements/${successDialog.id}/sign`);
          }}
          title="Agreement draft created"
          description="The draft is ready for review before invitations are sent."
          actionLabel="Review agreement"
        />
      </main>
    </DashboardShell>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 border-b border-zinc-100 py-3 last:border-0 dark:border-zinc-800">
      <span className="mt-0.5 text-zinc-400">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] text-zinc-500">{label}</p>
        <p className="break-words text-sm text-zinc-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}
function ReviewItem({
  label,
  value,
  warning,
}: {
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <p className="text-xs text-zinc-500">{label}</p>
      <p
        className={cn(
          'mt-1 text-sm font-medium',
          warning ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-950 dark:text-white',
        )}
      >
        {value}
      </p>
    </div>
  );
}
