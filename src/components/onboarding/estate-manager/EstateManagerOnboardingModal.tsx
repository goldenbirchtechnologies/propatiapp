'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import { useMemo, useState } from 'react';
import { useEntrance } from '@/hooks/useEntrance';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  FileCheck2,
  FileUp,
  Landmark,
  Loader2,
  LockKeyhole,
  Plus,
  Scale,
  ShieldCheck,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  ESTATE_MANAGER_STAGES,
  type BeneficialOwner,
  type EstateManagerOnboardingDetails,
  type EstateManagerOnboardingSnapshot,
  type EstateManagerStageId,
  type OnboardingDocument,
} from '@/lib/estate-manager/onboarding';

const inputClass =
  'min-h-11 w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#177c67] focus:ring-4 focus:ring-[#177c67]/10 disabled:cursor-not-allowed disabled:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-zinc-500';
const labelClass = 'mb-2 block text-[13px] font-semibold text-zinc-800 dark:text-zinc-200';
const helpClass = 'mt-1.5 text-xs leading-5 text-zinc-500 dark:text-zinc-400';

interface EstateManagerOnboardingModalProps {
  open: boolean;
  initialSnapshot: EstateManagerOnboardingSnapshot;
  onOpenChange: (open: boolean) => void;
}
type SaveResponse = EstateManagerOnboardingSnapshot;

const STATUS_LABELS: Record<string, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Complete',
  locked: 'Locked',
  pending: 'Submitted',
  under_review: 'Under review',
  action_required: 'Action required',
  approved: 'Verified',
  rejected: 'Rejected',
  expired: 'Expired',
};

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-[#e8f6ef] text-[#126247] dark:bg-emerald-400/10 dark:text-emerald-300',
  approved: 'bg-[#e8f6ef] text-[#126247] dark:bg-emerald-400/10 dark:text-emerald-300',
  in_progress: 'bg-[#eaf4f1] text-[#176b5b] dark:bg-teal-400/10 dark:text-teal-300',
  under_review: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300',
  pending: 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300',
  action_required: 'bg-orange-50 text-orange-700 dark:bg-orange-400/10 dark:text-orange-300',
  rejected: 'bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300',
  expired: 'bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-300',
  locked: 'bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-400',
  not_started: 'bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-400',
};

function statusLabel(value: string) {
  return STATUS_LABELS[value] ?? value.replaceAll('_', ' ');
}

function StatusBadge({ value }: { value: string }) {
  const localLabel = useStaticLabel();
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold', STATUS_STYLES[value] ?? STATUS_STYLES.not_started)}>
      {value === 'completed' || value === 'approved' ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
      {localLabel(statusLabel(value))}
    </span>
  );
}

function Field({
  label,
  children,
  hint,
  required,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className={labelClass}>
        {label} {required ? <span className="text-[#c34f38]">*</span> : <span className="font-normal text-zinc-400">optional</span>}
      </label>
      {children}
      {hint ? <p className={helpClass}>{hint}</p> : null}
    </div>
  );
}

function SectionHeading({ icon: Icon, eyebrow, title, description }: { icon: React.ComponentType<{ className?: string }>; eyebrow: string; title: string; description: string }) {
  return (
    <div className="mb-6 flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eaf4f1] text-[#147664] dark:bg-teal-400/10 dark:text-teal-300">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#177c67] dark:text-teal-300">{eyebrow}</p>
        <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">{title}</h2>
        <p className="mt-1 max-w-[58ch] text-sm leading-6 text-zinc-500 dark:text-zinc-400">{description}</p>
      </div>
    </div>
  );
}

function DocumentUpload({
  id,
  label,
  document: value,
  multiple = false,
  onUploaded,
}: {
  id: string;
  label: string;
  document?: OnboardingDocument;
  multiple?: boolean;
  onUploaded: (document: OnboardingDocument) => void;
}) {
  const copyText = useTranslations();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Use a PDF, JPG, PNG or WebP file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Files must be 10 MB or smaller.');
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('type', 'verification');
      const response = await fetch('/api/documents', { method: 'POST', body: form });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.document) throw new Error(body?.error || 'The document could not be uploaded.');
      onUploaded({
        id: body.document.id,
        name: body.document.name,
        url: body.document.url,
        type: 'verification',
        status: 'submitted',
        uploadedAt: new Date().toISOString(),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The document could not be uploaded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 p-3 dark:border-white/15 dark:bg-white/[0.025]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">{label}</p>
          {value ? (
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-[#177c67] dark:text-teal-300">
              <FileCheck2 className="h-3.5 w-3.5 shrink-0" /> {value.name}
            </p>
          ) : (
            <p className="mt-1 text-xs text-zinc-500">No document uploaded</p>
          )}
        </div>
        <label htmlFor={id} className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition hover:border-[#177c67] hover:text-[#177c67] dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
          {value ? 'Replace' : copyText('onboarding.upload')}
          <input id={id} className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple={multiple} disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.currentTarget.value = ''; }} />
        </label>
      </div>
      {error ? <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">{error}</p> : null}
    </div>
  );
}

function TextArea({ value, onChange, rows = 3, placeholder }: { value?: string; onChange: (value: string) => void; rows?: number; placeholder?: string }) {
  return <textarea className={cn(inputClass, 'min-h-0 resize-y')} rows={rows} value={value ?? ''} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />;
}

function BusinessPhoneVerification({ phone, verified, onChange, onVerified }: { phone?: string; verified?: boolean; onChange: (value: string) => void; onVerified: () => void }) {
  const copyText = useTranslations();

  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/onboarding/estate-manager/phone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'send', phone }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || copyText('workflow.codeFailed'));
      setSent(true);
      setDevCode(body?.data?.devCode ?? null);
      setMessage('Code sent. It expires in five minutes.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : copyText('workflow.codeFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/onboarding/estate-manager/phone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'verify', code }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || 'Could not verify the code.');
      onVerified();
      setMessage('Business phone verified.');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not verify the code.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2"><div className="flex gap-2"><input className={inputClass} type="tel" value={phone ?? ''} onChange={(event) => { onChange(event.target.value); setSent(false); setMessage(null); }} placeholder="+234 801 234 5678" /><button type="button" onClick={() => void sendCode()} disabled={busy || !phone || verified} className="min-h-11 shrink-0 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition hover:border-[#177c67] hover:text-[#177c67] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200">{verified ? copyText('common.verified') : busy ? copyText('common.sending') : sent ? copyText('authentication.resendCode') : 'Send code'}</button></div>{sent && !verified ? <div className="flex gap-2"><input className={inputClass} inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" /><button type="button" onClick={() => void verifyCode()} disabled={busy || code.length !== 6} className="min-h-11 shrink-0 rounded-lg bg-[#176b5b] px-3 text-xs font-semibold text-white transition hover:bg-[#125647] disabled:cursor-not-allowed disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : copyText('authentication.verify')}</button></div> : null}{devCode ? <p className="text-xs text-amber-700 dark:text-amber-300">Development code: {devCode}</p> : null}{message ? <p className={cn('text-xs', verified ? 'text-[#177c67] dark:text-teal-300' : 'text-zinc-500 dark:text-zinc-400')}>{message}</p> : null}</div>;
}

export default function EstateManagerOnboardingModal({ open, initialSnapshot, onOpenChange }: EstateManagerOnboardingModalProps) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [stageIndex, setStageIndex] = useState(() => {
    const firstIncomplete = initialSnapshot.stages.findIndex((stage) => !stage.complete);
    return firstIncomplete === -1 ? ESTATE_MANAGER_STAGES.length - 1 : Math.max(0, firstIncomplete);
  });
  const [accountNumber, setAccountNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const stage = ESTATE_MANAGER_STAGES[stageIndex] ?? ESTATE_MANAGER_STAGES[0];
  const stepRef = useEntrance<HTMLElement>('step', open ? stageIndex : null);
  const details = snapshot.details;
  const firstIncomplete = snapshot.stages.findIndex((item) => !item.complete);
  const percent = snapshot.progress;
  const docs = [details.registrationCertificate, details.professionalCertificate, ...(details.authorityDocuments ?? [])].filter(Boolean) as OnboardingDocument[];

  const patchDetails = (patch: Partial<EstateManagerOnboardingDetails>) => {
    setSnapshot((current) => ({ ...current, details: { ...current.details, ...patch } }));
    setNotice(null);
  };

  const payloadFor = (stageId: EstateManagerStageId): Record<string, unknown> => {
    if (stageId === 'business') return {
      businessStructure: details.businessStructure,
      country: details.country,
      state: details.state,
      city: details.city,
      lga: details.lga,
      registeredBusinessName: details.registeredBusinessName,
      tradingName: details.tradingName,
      registeredOfficeAddress: details.registeredOfficeAddress,
      operatingAddress: details.operatingAddress,
      sameAddress: details.sameAddress,
    };
    if (stageId === 'firm') return {
      legalBusinessName: details.legalBusinessName,
      cacNumber: details.cacNumber,
      registrationType: details.registrationType,
      registrationDate: details.registrationDate,
      registrationCertificate: details.registrationCertificate,
      businessEmail: details.businessEmail,
      businessPhone: details.businessPhone,
      businessPhoneVerified: details.businessPhoneVerified,
      website: details.website,
      owners: details.owners,
    };
    if (stageId === 'compliance') return {
      professionalRegistrationStatus: details.professionalRegistrationStatus,
      professionalBody: details.professionalBody,
      membershipNumber: details.membershipNumber,
      licenceCategory: details.licenceCategory,
      licenceIssueDate: details.licenceIssueDate,
      licenceExpiryDate: details.licenceExpiryDate,
      professionalCertificate: details.professionalCertificate,
    };
    if (stageId === 'authority') return {
      authorityType: details.authorityType,
      authorityDocuments: details.authorityDocuments,
      authorityScope: details.authorityScope,
      commencementDate: details.commencementDate,
      expiryDate: details.expiryDate,
      authorisedSignatory: details.authorisedSignatory,
    };
    if (stageId === 'financial') return {
      bankName: details.bankName,
      bankCode: details.bankCode,
      accountName: details.accountName,
      accountNumber: accountNumber.replace(/\D/g, '') || undefined,
      accountNumberMasked: details.accountNumberMasked,
      accountVerified: details.accountVerified,
      accountVerificationState: details.accountVerificationState,
      accountOwnershipConfirmed: details.accountOwnershipConfirmed,
      managementFeeArrangement: details.managementFeeArrangement,
      rentCollectionConfiguration: details.rentCollectionConfiguration,
      clientFundsHandling: details.clientFundsHandling,
      settlementPreference: details.settlementPreference,
    };
    return {
      declarationAccepted: details.declarationAccepted,
      consentAccepted: details.consentAccepted,
      workspaceSetup: details.workspaceSetup,
    };
  };

  async function saveStage(stageId: EstateManagerStageId): Promise<SaveResponse | null> {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/onboarding/estate-manager', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: stageId, data: payloadFor(stageId) }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) throw new Error(body?.error || 'We could not save this stage.');
      const next = body.data as SaveResponse;
      setSnapshot(next);
      if (stageId === 'financial' && next.details.accountVerified) setAccountNumber('');
      setNotice('Saved to your application.');
      return next;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not save this stage.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function continueToNext() {
    const next = await saveStage(stage.id);
    if (!next) return;
    if (!next.stages[stageIndex]?.complete) {
      setError('Complete the required fields in this stage before continuing.');
      return;
    }
    setStageIndex((current) => Math.min(current + 1, ESTATE_MANAGER_STAGES.length - 1));
  }

  async function submitForReview() {
    const saved = await saveStage('review');
    if (!saved || !saved.stages.every((item) => item.complete)) {
      setError('Finish the outstanding stages before submitting this application.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/onboarding/estate-manager/submit', { method: 'POST' });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) throw new Error(body?.error || 'We could not submit the application.');
      setSnapshot(body.data as EstateManagerOnboardingSnapshot);
      setNotice('Application submitted. We will notify you when the review changes.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not submit the application.');
    } finally {
      setSubmitting(false);
    }
  }

  const isSubmitted = ['pending', 'under_review'].includes(snapshot.verification?.status ?? '');
  const isVerified = snapshot.verification?.status === 'approved';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="flex h-[calc(100dvh-1.5rem)] max-h-[calc(100dvh-1.5rem)] max-w-[min(1180px,calc(100vw-1.5rem))] flex-col overflow-hidden border-zinc-200/90 bg-[#f8faf9] p-0 shadow-[0_32px_100px_-24px_rgba(0,44,35,0.45)] dark:border-white/10 dark:bg-[#101715] sm:h-[min(900px,calc(100dvh-3rem))] sm:max-h-[calc(100dvh-3rem)]">
        <DialogTitle className="sr-only">Estate manager business verification</DialogTitle>
        <DialogDescription className="sr-only">Complete six stages to submit the estate management firm for review.</DialogDescription>
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-4 border-b border-zinc-200/80 bg-white px-5 py-4 dark:border-white/10 dark:bg-[#121a17] sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#176b5b] text-white shadow-sm"><Building2 className="h-4.5 w-4.5" /></div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">{copyText('onboarding.businessVerification')}</p>
                <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">Estate management firm application</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <LocaleSwitcher />
              <div className="hidden text-right sm:block"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">{copyText('onboarding.applicationProgress')}</p><p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">{percent}% saved</p></div>
              <button type="button" onClick={() => onOpenChange(false)} className="grid h-9 w-9 place-items-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177c67]/40 dark:hover:bg-white/10 dark:hover:text-white" aria-label="Close onboarding">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:overflow-hidden">
            <div className="lg:grid lg:h-full lg:grid-cols-[minmax(0,1fr)_300px]">
            <main ref={stepRef} className="px-5 py-6 sm:px-8 sm:py-8 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
              <div className="mb-7 flex items-center justify-between gap-4">
                <div><p className="text-xs font-semibold text-[#177c67] dark:text-teal-300">{copyText('setupSteps.stageStageOf6', { stage: stage.number })}</p><h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white sm:text-[28px]">{localLabel(stage.title)}</h1></div>
                <span className="hidden items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 shadow-sm ring-1 ring-zinc-200 sm:inline-flex dark:bg-white/[0.05] dark:text-zinc-300 dark:ring-white/10"><LockKeyhole className="h-3.5 w-3.5" /> Saved privately</span>
              </div>

              {snapshot.verification?.status === 'action_required' || snapshot.verification?.status === 'rejected' ? (
                <div className="mb-6 flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50/80 px-4 py-3 text-sm text-orange-900 dark:border-orange-400/20 dark:bg-orange-400/10 dark:text-orange-100"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div><p className="font-semibold">{snapshot.verification.status === 'rejected' ? 'Changes are needed before approval' : 'Additional information requested'}</p><p className="mt-1 leading-5 text-orange-800/80 dark:text-orange-100/80">{snapshot.verification.adminNotes || 'Review the saved information, make the requested changes and submit again.'}</p></div></div>
              ) : null}

              {stage.id === 'business' ? <BusinessStage details={details} patchDetails={patchDetails} /> : null}
              {stage.id === 'firm' ? <FirmStage details={details} patchDetails={patchDetails} /> : null}
              {stage.id === 'compliance' ? <ComplianceStage details={details} patchDetails={patchDetails} /> : null}
              {stage.id === 'authority' ? <AuthorityStage details={details} patchDetails={patchDetails} /> : null}
              {stage.id === 'financial' ? <FinancialStage details={details} patchDetails={patchDetails} accountNumber={accountNumber} setAccountNumber={setAccountNumber} /> : null}
              {stage.id === 'review' ? <ReviewStage details={details} snapshot={snapshot} patchDetails={patchDetails} docs={docs} /> : null}

              {error ? <p role="alert" className="mt-6 flex items-center gap-2 text-sm font-medium text-rose-600 dark:text-rose-300"><AlertCircle className="h-4 w-4" /> {error}</p> : null}
              {notice ? <p role="status" className="mt-6 flex items-center gap-2 text-sm font-medium text-[#177c67] dark:text-teal-300"><CheckCircle2 className="h-4 w-4" /> {notice}</p> : null}

              <footer className="mt-8 flex flex-col-reverse gap-3 border-t border-zinc-200/80 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
                <button type="button" onClick={() => setStageIndex((current) => Math.max(0, current - 1))} disabled={stageIndex === 0 || saving || submitting} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"><ArrowLeft className="h-4 w-4" /> {copyText('common.back')}</button>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                  <button type="button" onClick={() => void saveStage(stage.id)} disabled={saving || submitting} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:border-[#177c67] hover:text-[#177c67] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"><span>{saving ? copyText('common.saving') : 'Save progress'}</span></button>
                  {stage.id === 'review' ? <button type="button" onClick={() => void submitForReview()} disabled={saving || submitting || isSubmitted || isVerified} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#176b5b] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125647] disabled:cursor-not-allowed disabled:opacity-50">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}{isVerified ? copyText('common.verified') : isSubmitted ? copyText('common.underReview') : copyText('workspace.submitForReview')}</button> : <button type="button" onClick={() => void continueToNext()} disabled={saving || submitting} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#176b5b] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#125647] disabled:cursor-not-allowed disabled:opacity-50">{copyText('common.continue')} <ArrowRight className="h-4 w-4" /></button>}
                </div>
              </footer>
            </main>

            <aside className="border-t border-zinc-200/80 bg-white px-5 py-6 dark:border-white/10 dark:bg-[#121a17] lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:px-5 lg:py-7">
              <div className="mb-6 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[0.14em] text-zinc-400">Your application</p><span className="text-sm font-bold tabular-nums text-[#177c67] dark:text-teal-300">{percent}%</span></div>
              <div className="mb-7 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/10">
                <div className="h-full origin-left rounded-full bg-[#177c67] motion-safe:transition-transform motion-safe:duration-200" style={{ transform: `scaleX(${percent / 100})` }} />
              </div>
              <nav aria-label="Business verification stages" className="space-y-1">
                {snapshot.stages.map((item, index) => {
                  const active = index === stageIndex;
                  const locked = item.status === 'locked' && index > firstIncomplete;
                  return <button key={item.id} type="button" disabled={locked} onClick={() => { setError(null); setNotice(null); setStageIndex(index); }} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177c67]/40', active ? 'bg-[#eaf4f1] dark:bg-teal-400/10' : 'hover:bg-zinc-50 dark:hover:bg-white/[0.04]', locked && 'cursor-not-allowed opacity-55')}><span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold', item.complete ? 'bg-[#d8f1e5] text-[#126247] dark:bg-emerald-400/15 dark:text-emerald-300' : active ? 'bg-[#176b5b] text-white' : 'bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-400')}>{item.complete ? <Check className="h-4 w-4" /> : locked ? <LockKeyhole className="h-3.5 w-3.5" /> : item.number}</span><span className="min-w-0 flex-1"><span className={cn('block truncate text-[13px] font-semibold', active ? 'text-[#176b5b] dark:text-teal-300' : 'text-zinc-800 dark:text-zinc-200')}>{localLabel(item.shortTitle)}</span><span className="mt-0.5 block text-[11px] text-zinc-500 dark:text-zinc-400">{locked ? copyText('setupSteps.completeThePreviousStageFirst') : localLabel(statusLabel(item.status))}</span></span>{active ? <ChevronRight className="h-4 w-4 shrink-0 text-[#177c67]" /> : null}</button>;
                })}
              </nav>

              <div className="mt-7 border-t border-zinc-200/80 pt-6 dark:border-white/10"><p className="text-xs font-bold uppercase tracking-[0.14em] text-zinc-400">Document checklist</p><div className="mt-3 space-y-2.5">{[{ label: 'Registration certificate', present: Boolean(details.registrationCertificate) }, { label: 'Professional certificate', present: Boolean(details.professionalCertificate) || details.professionalRegistrationStatus === 'not_required' }, { label: 'Authority documents', present: Boolean(details.authorityDocuments?.length) }].map((item) => <div key={item.label} className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">{item.present ? <CheckCircle2 className="h-4 w-4 text-[#177c67]" /> : <span className="h-4 w-4 rounded-full border border-zinc-300 dark:border-white/20" />}{item.label}</div>)}</div></div>

              <div className="mt-7 border-t border-zinc-200/80 pt-6 dark:border-white/10"><p className="text-xs font-bold uppercase tracking-[0.14em] text-zinc-400">{copyText('workflow.verification')}</p><div className="mt-3 flex items-center justify-between gap-3"><span className="text-sm text-zinc-600 dark:text-zinc-300">Business review</span><StatusBadge value={snapshot.verification?.status ?? (percent ? 'in_progress' : 'not_started')} /></div>{snapshot.verification?.reviewedAt ? <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Last updated by the review team. Details stay editable if more information is requested.</p> : <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Your information is saved as a draft until you submit it for review.</p>}</div>

              <div className="mt-7 rounded-xl bg-[#f2f7f5] p-4 dark:bg-white/[0.05]"><div className="flex items-start gap-2.5"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-[#177c67]" /><div><p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Need help?</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">You can leave and return later. We only show saved information here.</p></div></div></div>
            </aside>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BusinessStage({ details, patchDetails }: { details: EstateManagerOnboardingDetails; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void }) {
  const copyText = useTranslations();

  return <div><SectionHeading icon={Building2} eyebrow="Stage 01" title="Who operates the business?" description="Requirements change depending on whether you operate alone, with partners or through a registered company." /><div className="space-y-6"><Field label="Operating structure" required><div className="grid gap-2 sm:grid-cols-3">{[['individual', 'Individual operator', 'A sole practitioner or personal business'], ['partnership', 'Partnership', 'Two or more operating partners'], ['limited_company', 'Limited company', 'A CAC-registered company']] .map(([value, label, desc]) => <button type="button" key={value} onClick={() => patchDetails({ businessStructure: value as EstateManagerOnboardingDetails['businessStructure'] })} className={cn('rounded-xl border px-3.5 py-3 text-left transition', details.businessStructure === value ? 'border-[#177c67] bg-[#eaf4f1] ring-2 ring-[#177c67]/10 dark:bg-teal-400/10' : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-white/10 dark:bg-white/[0.03]')}><span className="block text-sm font-semibold text-zinc-900 dark:text-white">{label}</span><span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{desc}</span></button>)}</div></Field><div className="grid gap-5 sm:grid-cols-2"><Field label={copyText('common.country')} required><select className={inputClass} value={details.country ?? ''} onChange={(e) => patchDetails({ country: e.target.value })}><option value="">Select country</option><option>Nigeria</option><option>Ghana</option><option>United Kingdom</option></select></Field><Field label={copyText('workflow.region')} required><input className={inputClass} value={details.state ?? ''} onChange={(e) => patchDetails({ state: e.target.value })} placeholder="Lagos" /></Field><Field label={copyText('common.city')} required><input className={inputClass} value={details.city ?? ''} onChange={(e) => patchDetails({ city: e.target.value })} placeholder="Ikeja" /></Field><Field label="LGA / local authority" required><input className={inputClass} value={details.lga ?? ''} onChange={(e) => patchDetails({ lga: e.target.value })} placeholder="Ikeja" /></Field></div><div className="grid gap-5 sm:grid-cols-2"><Field label={copyText('operations.registeredBusinessName')} required><input className={inputClass} value={details.registeredBusinessName ?? ''} onChange={(e) => patchDetails({ registeredBusinessName: e.target.value })} placeholder="Harbourline Property Services" /></Field><Field label="Trading name"><input className={inputClass} value={details.tradingName ?? ''} onChange={(e) => patchDetails({ tradingName: e.target.value })} placeholder="Harbourline Homes" /></Field><Field label="Registered office address" required><TextArea value={details.registeredOfficeAddress} onChange={(value) => patchDetails({ registeredOfficeAddress: value })} placeholder="12 Awolowo Road, Ikoyi, Lagos" /></Field><Field label="Operating address" required hint="Use the checkbox when the operating address is the same as the registered office."><TextArea value={details.operatingAddress} onChange={(value) => patchDetails({ operatingAddress: value })} placeholder="Where the team actually works" /></Field></div><label className="flex items-start gap-3 text-sm text-zinc-700 dark:text-zinc-300"><input className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-[#176b5b] focus:ring-[#177c67]" type="checkbox" checked={details.sameAddress === true} onChange={(e) => patchDetails({ sameAddress: e.target.checked, operatingAddress: e.target.checked ? details.registeredOfficeAddress : details.operatingAddress })} />Registered and operating addresses are the same</label></div></div>;
}

function FirmStage({ details, patchDetails }: { details: EstateManagerOnboardingDetails; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void }) {
  const copyText = useTranslations();

  const owners = details.owners ?? [];
  const addOwner = () => patchDetails({ owners: [...owners, { id: `${Date.now()}`, name: '', role: '', ownershipPercent: '' }] });
  const updateOwner = (id: string, patch: Partial<BeneficialOwner>) => patchDetails({ owners: owners.map((owner) => owner.id === id ? { ...owner, ...patch } : owner) });
  return <div><SectionHeading icon={UsersRound} eyebrow="Stage 02" title="Establish the firm" description="Add the legal entity, business contacts and the people who own or direct it. CAC details only apply where the structure requires registration." /><div className="space-y-6"><div className="grid gap-5 sm:grid-cols-2"><Field label="Legal business name" required><input className={inputClass} value={details.legalBusinessName ?? ''} onChange={(e) => patchDetails({ legalBusinessName: e.target.value })} placeholder="Harbourline Property Services" /></Field><Field label={copyText('workflow.businessEmail')} required><input className={inputClass} type="email" value={details.businessEmail ?? ''} onChange={(e) => patchDetails({ businessEmail: e.target.value })} placeholder="operations@harbourline.ng" /></Field><Field label="Business telephone" required hint="We send a one-time code to confirm this business contact."><BusinessPhoneVerification phone={details.businessPhone} verified={details.businessPhoneVerified} onChange={(value) => patchDetails({ businessPhone: value, businessPhoneVerified: false })} onVerified={() => patchDetails({ businessPhoneVerified: true })} /></Field><Field label="Website"><input className={inputClass} type="url" value={details.website ?? ''} onChange={(e) => patchDetails({ website: e.target.value })} placeholder="https://harbourline.ng" /></Field></div>{details.businessStructure !== 'individual' ? <div className="rounded-xl border border-[#dcebe6] bg-[#f3f8f6] p-4 dark:border-teal-300/10 dark:bg-teal-400/[0.06]"><p className="text-sm font-semibold text-zinc-900 dark:text-white">Registration details</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">A partnership or limited company needs its registration record before it can be submitted.</p><div className="mt-4 grid gap-5 sm:grid-cols-2"><Field label={copyText('workspace.cacRegistrationNumber')} required><input className={inputClass} value={details.cacNumber ?? ''} onChange={(e) => patchDetails({ cacNumber: e.target.value })} placeholder="RC 1849204" /></Field><Field label="Registration type" required><select className={inputClass} value={details.registrationType ?? ''} onChange={(e) => patchDetails({ registrationType: e.target.value })}><option value="">Select type</option><option value="business_name">Business name</option><option value="limited_company">{copyText('operations.limitedCompany')}</option><option value="partnership">{copyText('operations.partnership')}</option></select></Field><Field label="Registration date" required><input className={inputClass} type="date" value={details.registrationDate ?? ''} onChange={(e) => patchDetails({ registrationDate: e.target.value })} /></Field><DocumentUpload id="estate-registration-certificate" label="Business registration certificate" document={details.registrationCertificate} onUploaded={(document) => patchDetails({ registrationCertificate: document })} /></div></div> : null}<div><div className="mb-3 flex items-center justify-between gap-3"><div><p className={labelClass}>Owners and directors <span className="text-[#c34f38">*</span></p><p className={helpClass}>Add every person who owns or directs the operating entity.</p></div><button type="button" onClick={addOwner} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition hover:border-[#177c67] hover:text-[#177c67] dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"><Plus className="h-3.5 w-3.5" /> Add person</button></div><div className="space-y-3">{owners.map((owner) => <div key={owner.id} className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-3 sm:grid-cols-[1.5fr_1fr_0.7fr_auto] dark:border-white/10 dark:bg-white/[0.03]"><input className={inputClass} value={owner.name} onChange={(e) => updateOwner(owner.id, { name: e.target.value })} placeholder={copyText('common.fullName')} /><input className={inputClass} value={owner.role} onChange={(e) => updateOwner(owner.id, { role: e.target.value })} placeholder="Director / partner" /><input className={inputClass} inputMode="decimal" value={owner.ownershipPercent} onChange={(e) => updateOwner(owner.id, { ownershipPercent: e.target.value })} placeholder="% owned" /><button type="button" aria-label="Remove person" onClick={() => patchDetails({ owners: owners.filter((item) => item.id !== owner.id) })} className="grid h-11 w-11 place-items-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-400/10"><X className="h-4 w-4" /></button></div>)}</div>{owners.length === 0 ? <button type="button" onClick={addOwner} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 py-4 text-xs font-semibold text-zinc-500 transition hover:border-[#177c67] hover:text-[#177c67] dark:border-white/15"><UserRound className="h-4 w-4" /> Add the first owner or director</button> : null}</div><div className="rounded-xl border border-[#dcebe6] bg-[#f3f8f6] p-4 text-sm dark:border-teal-300\/10 dark:bg-teal-400\/[0.06]"><p className="font-semibold text-zinc-900 dark:text-white">Tax identity</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Tax verification is completed in the Verification Centre through Dojah. Do not enter a TIN in onboarding.</p></div></div></div>;
}

function ComplianceStage({ details, patchDetails }: { details: EstateManagerOnboardingDetails; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void }) {
  const copyText = useTranslations();

  const registered = details.professionalRegistrationStatus === 'registered';
  return <div><SectionHeading icon={Scale} eyebrow="Stage 03" title="Show the credential that applies" description="Professional registration is conditional. Choose Not applicable when the firm's activities do not legally require a professional licence." /><div className="space-y-6"><Field label="Professional registration status" required><div className="grid gap-2 sm:grid-cols-2"><button type="button" onClick={() => patchDetails({ professionalRegistrationStatus: 'registered' })} className={cn('rounded-xl border p-4 text-left transition', registered ? 'border-[#177c67] bg-[#eaf4f1] dark:bg-teal-400/10' : 'border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.03]')}><span className="text-sm font-semibold text-zinc-900 dark:text-white">{copyText('workflow.registered')}</span><span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">I hold a current professional registration or licence.</span></button><button type="button" onClick={() => patchDetails({ professionalRegistrationStatus: 'not_required' })} className={cn('rounded-xl border p-4 text-left transition', !registered && details.professionalRegistrationStatus === 'not_required' ? 'border-[#177c67] bg-[#eaf4f1] dark:bg-teal-400/10' : 'border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.03]')}><span className="text-sm font-semibold text-zinc-900 dark:text-white">{copyText('common.notApplicable')}</span><span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">My activities do not require this registration.</span></button></div></Field>{registered ? <><div className="grid gap-5 sm:grid-cols-2"><Field label="Professional body" required><input className={inputClass} value={details.professionalBody ?? ''} onChange={(e) => patchDetails({ professionalBody: e.target.value })} placeholder="NIESV / ESVARBON" /></Field><Field label="Membership or licence number" required><input className={inputClass} value={details.membershipNumber ?? ''} onChange={(e) => patchDetails({ membershipNumber: e.target.value })} placeholder="ESV-2024-00123" /></Field><Field label="Licence category" required><input className={inputClass} value={details.licenceCategory ?? ''} onChange={(e) => patchDetails({ licenceCategory: e.target.value })} placeholder="Estate surveyor and valuer" /></Field><DocumentUpload id="estate-professional-certificate" label="Professional certificate" document={details.professionalCertificate} onUploaded={(document) => patchDetails({ professionalCertificate: document })} /></div><div className="grid gap-5 sm:grid-cols-2"><Field label="Issue date" required><input className={inputClass} type="date" value={details.licenceIssueDate ?? ''} onChange={(e) => patchDetails({ licenceIssueDate: e.target.value })} /></Field><Field label={copyText('workspace.expiryDate')} required><input className={inputClass} type="date" value={details.licenceExpiryDate ?? ''} onChange={(e) => patchDetails({ licenceExpiryDate: e.target.value })} /></Field></div></> : <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm leading-6 text-zinc-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300">We will record this choice in the application. It does not mark a professional credential as verified.</div>}</div></div>;
}

function AuthorityStage({ details, patchDetails }: { details: EstateManagerOnboardingDetails; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void }) {
  const copyText = useTranslations();

  const documents = details.authorityDocuments ?? [];
  return <div><SectionHeading icon={FileCheck2} eyebrow="Stage 04" title="Connect the firm to the owners it serves" description="Upload the mandate that gives the firm permission to manage property, collect rent or represent a landlord." /><div className="space-y-6"><Field label="Authority type" required><select className={inputClass} value={details.authorityType ?? ''} onChange={(e) => patchDetails({ authorityType: e.target.value as EstateManagerOnboardingDetails['authorityType'] })}><option value="">Select authority type</option><option value="management_agreement">Property management agreement</option><option value="power_of_attorney">Power of attorney</option><option value="landlord_authorisation">Landlord authorisation</option><option value="appointment_letter">Appointment letter</option></select></Field><div><div className="mb-3 flex items-center justify-between gap-3"><div><p className={labelClass}>{copyText('workflow.supporting')} <span className="text-[#c34f38">*</span></p><p className={helpClass}>Add the document that covers this mandate. You can replace it if the owner issues an updated version.</p></div><label htmlFor="estate-authority-document-add" className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition hover:border-[#177c67] hover:text-[#177c67] dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"><Plus className="h-3.5 w-3.5" /> Add document<input id="estate-authority-document-add" className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 10 * 1024 * 1024) return; const form = new FormData(); form.append('file', file); form.append('type', 'verification'); const response = await fetch('/api/documents', { method: 'POST', body: form }); const body = await response.json().catch(() => null); if (response.ok && body?.document) patchDetails({ authorityDocuments: [...documents, { id: body.document.id, name: body.document.name, url: body.document.url, type: 'verification', status: 'submitted', uploadedAt: new Date().toISOString() }] }); event.currentTarget.value = ''; }} /></label></div><div className="space-y-2">{documents.map((document) => <div key={document.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.03]"><span className="flex min-w-0 items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200"><FileCheck2 className="h-4 w-4 shrink-0 text-[#177c67]" /> <span className="truncate">{document.name}</span></span><button type="button" onClick={() => patchDetails({ authorityDocuments: documents.filter((item) => item.id !== document.id) })} className="text-zinc-400 hover:text-rose-600" aria-label={copyText('workflow.remove', { value: document.name })}><X className="h-4 w-4" /></button></div>)}{documents.length === 0 ? <div className="rounded-xl border border-dashed border-zinc-300 py-6 text-center text-xs text-zinc-500 dark:border-white/15">No authority document uploaded</div> : null}</div></div><div className="grid gap-5 sm:grid-cols-2"><Field label="Scope of authority" required><TextArea value={details.authorityScope} onChange={(value) => patchDetails({ authorityScope: value })} placeholder="Rent collection, tenant placement and maintenance coordination" /></Field><Field label="Authorised signatory" required><input className={inputClass} value={details.authorisedSignatory ?? ''} onChange={(e) => patchDetails({ authorisedSignatory: e.target.value })} placeholder="Name and role of the signatory" /></Field><Field label={copyText('operations.commencementDate')} required><input className={inputClass} type="date" value={details.commencementDate ?? ''} onChange={(e) => patchDetails({ commencementDate: e.target.value })} /></Field><Field label={copyText('workspace.expiryDate')}><input className={inputClass} type="date" value={details.expiryDate ?? ''} onChange={(e) => patchDetails({ expiryDate: e.target.value })} /></Field></div></div></div>;
}

function FinancialStage({ details, patchDetails, accountNumber, setAccountNumber }: { details: EstateManagerOnboardingDetails; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void; accountNumber: string; setAccountNumber: (value: string) => void }) {
  const copyText = useTranslations();

  return <div><SectionHeading icon={Banknote} eyebrow="Stage 05" title="Keep operating money separate" description="This account is used for the firm's payout configuration. Client or landlord funds must remain clearly separated from operating money." /><div className="space-y-6"><div className="grid gap-5 sm:grid-cols-2"><Field label={copyText('common.bank')} required><input className={inputClass} value={details.bankName ?? ''} onChange={(e) => patchDetails({ bankName: e.target.value, accountVerified: false })} placeholder="Select from the bank directory" /></Field><Field label="Bank code" required hint="The account check uses the bank code and NUBAN on save."><input className={inputClass} value={details.bankCode ?? ''} onChange={(e) => patchDetails({ bankCode: e.target.value, accountVerified: false })} placeholder="058" /></Field><Field label={copyText('common.accountNumber')} required hint={details.accountNumberMasked ? `Saved account: ${details.accountNumberMasked}. Enter it again to replace it.` : 'We never display or store this number in the browser after verification.'}><input className={inputClass} inputMode="numeric" value={accountNumber} onChange={(e) => { setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 12)); patchDetails({ accountVerified: false }); }} placeholder={details.accountNumberMasked || '0123456789'} /></Field><Field label={copyText('common.accountName')} required><input className={inputClass} value={details.accountName ?? ''} onChange={(e) => patchDetails({ accountName: e.target.value })} placeholder="Harbourline Property Services" /></Field></div><div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', details.accountVerified ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-100' : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300')}>{details.accountVerified ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <Landmark className="mt-0.5 h-4 w-4 shrink-0" />}<div><p className="font-semibold">{details.accountVerified ? 'Account verified with the bank' : 'Account verification pending'}</p><p className="mt-1 text-xs leading-5 opacity-80">{details.accountVerified ? `The bank returned this account as ${details.accountName || 'the saved account name'}.` : 'Save this stage with the full bank code and NUBAN. We only mark it verified after the server-side bank lookup succeeds.'}</p></div></div><label className="flex items-start gap-3 text-sm text-zinc-700 dark:text-zinc-300"><input className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-[#176b5b] focus:ring-[#177c67]" type="checkbox" checked={details.accountOwnershipConfirmed === true} onChange={(e) => patchDetails({ accountOwnershipConfirmed: e.target.checked })} />I confirm this is the firm's operating payout account and is not a client or landlord funds account.</label><div className="grid gap-5 sm:grid-cols-2"><Field label="Management fee arrangement" required><input className={inputClass} value={details.managementFeeArrangement ?? ''} onChange={(e) => patchDetails({ managementFeeArrangement: e.target.value })} placeholder="10% of collected rent" /></Field><Field label="Rent collection configuration" required><select className={inputClass} value={details.rentCollectionConfiguration ?? ''} onChange={(e) => patchDetails({ rentCollectionConfiguration: e.target.value })}><option value="">Choose one</option><option value="firm_collects">Firm collects and settles to owners</option><option value="owner_collects">Owner collects directly</option><option value="mixed">Mixed by mandate</option></select></Field><Field label="Client funds handling" required><select className={inputClass} value={details.clientFundsHandling ?? ''} onChange={(e) => patchDetails({ clientFundsHandling: e.target.value })}><option value="">Choose one</option><option value="trust_account">Designated client trust account</option><option value="third_party_escrow">Third-party escrow</option><option value="owner_direct">Paid directly to owner</option></select></Field><Field label="Settlement preference" required><select className={inputClass} value={details.settlementPreference ?? ''} onChange={(e) => patchDetails({ settlementPreference: e.target.value })}><option value="">Choose one</option><option value="instant">Instant split transfer</option><option value="monthly">Monthly settlement</option><option value="annual">Annual settlement</option></select></Field></div></div></div>;
}

function ReviewStage({ details, snapshot, patchDetails, docs }: { details: EstateManagerOnboardingDetails; snapshot: EstateManagerOnboardingSnapshot; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void; docs: OnboardingDocument[] }) {
  const copyText = useTranslations();

  const reviewRows = useMemo(() => [{ label: 'Business identity', value: details.legalBusinessName || details.registeredBusinessName, stage: 0 }, { label: 'Jurisdiction', value: [details.city, details.state, details.country].filter(Boolean).join(', '), stage: 0 }, { label: 'Ownership', value: details.owners?.map((owner) => owner.name).filter(Boolean).join(', '), stage: 1 }, { label: 'Professional standing', value: details.professionalRegistrationStatus === 'not_required' ? 'Not applicable' : details.membershipNumber, stage: 2 }, { label: 'Management authority', value: details.authorityType?.replaceAll('_', ' '), stage: 3 }, { label: 'Payout account', value: details.accountVerified ? `${details.bankName} · ${details.accountNumberMasked}` : 'Not verified', stage: 4 }], [details]);
  return <div><SectionHeading icon={ClipboardCheck} eyebrow="Stage 06" title="Review before submission" description="This summary reflects saved application data. Edit any section to make a correction before sending it to the review team." /><div className="space-y-3">{reviewRows.map((row) => <div key={row.label} className="flex items-start justify-between gap-4 rounded-xl border border-zinc-200 bg-white px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.03]"><div className="min-w-0"><p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{row.label}</p><p className="mt-1 break-words text-sm font-medium capitalize text-zinc-900 dark:text-white">{row.value || copyText('common.notProvided')}</p></div><span className="shrink-0 text-[11px] font-semibold text-[#177c67]">{copyText('common.saved')}</span></div>)}</div><div className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]"><p className="text-sm font-semibold text-zinc-900 dark:text-white">Submitted documents</p><div className="mt-3 space-y-2">{docs.length ? docs.map((document) => <div key={document.id} className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300"><FileCheck2 className="h-4 w-4 text-[#177c67]" />{document.name}<span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-zinc-400">{document.status || 'submitted'}</span></div>) : <p className="text-xs text-zinc-500">{copyText('workflow.emptyUploads')}</p>}</div></div><div className="mt-6 space-y-3"><label className="flex items-start gap-3 text-sm leading-6 text-zinc-700 dark:text-zinc-300"><input className="mt-1 h-4 w-4 rounded border-zinc-300 text-[#176b5b] focus:ring-[#177c67]" type="checkbox" checked={details.declarationAccepted === true} onChange={(e) => patchDetails({ declarationAccepted: e.target.checked })} />I declare that the information and documents provided for this business application are accurate and complete.</label><label className="flex items-start gap-3 text-sm leading-6 text-zinc-700 dark:text-zinc-300"><input className="mt-1 h-4 w-4 rounded border-zinc-300 text-[#176b5b] focus:ring-[#177c67]" type="checkbox" checked={details.consentAccepted === true} onChange={(e) => patchDetails({ consentAccepted: e.target.checked })} />I consent to Propati reviewing these records and contacting the firm for additional information where necessary.</label></div>{snapshot.verification?.status === 'approved' ? <WorkspaceActivation details={details} patchDetails={patchDetails} /> : null}</div>;
}

function WorkspaceActivation({ details, patchDetails }: { details: EstateManagerOnboardingDetails; patchDetails: (patch: Partial<EstateManagerOnboardingDetails>) => void }) {
  const items: Array<[keyof NonNullable<EstateManagerOnboardingDetails['workspaceSetup']>, string]> = [['serviceCoverage', 'Set service coverage'], ['propertyPortfolio', 'Add the initial property portfolio'], ['managementOperations', 'Define management operations'], ['teamAndPermissions', 'Invite the team and set permissions'], ['maintenanceContacts', 'Add maintenance contacts and escalation'], ['communicationPreferences', 'Choose communication preferences'], ['agreementTemplates', 'Prepare agreement templates'], ['operationalPayments', 'Confirm operational payment preferences']];
  const workspace = details.workspaceSetup ?? {};
  return <div className="mt-7 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-400/20 dark:bg-emerald-400/[0.08]"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" /><div><p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">Business verified. Configure the workspace next.</p><p className="mt-1 text-xs leading-5 text-emerald-900/70 dark:text-emerald-100/70">These operational tasks are separate from business verification and can be completed at your own pace.</p></div></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{items.map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-lg bg-white/70 px-3 py-2.5 text-xs font-medium text-emerald-950 dark:bg-black/10 dark:text-emerald-50"><input type="checkbox" checked={workspace[key] === true} onChange={(e) => patchDetails({ workspaceSetup: { ...workspace, [key]: e.target.checked } })} className="h-4 w-4 rounded border-emerald-300 text-emerald-700 focus:ring-emerald-600" />{label}</label>)}</div></div>;
}
