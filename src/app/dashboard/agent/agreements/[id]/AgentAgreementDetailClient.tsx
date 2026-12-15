'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Copy,
  Download,
  FileText,
  FolderOpen,
  LoaderCircle,
  MapPin,
  PenLine,
  RefreshCcw,
  Send,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  AGREEMENT_STATUS_LABELS,
  findAgreementType,
  findCategory,
  isRecord,
  stringFrom,
  type AgreementWorkflowStatus,
} from '@/lib/agreements/catalog';
import {
  getAgreementWorkflow,
  getTemplateVars,
  resolveWorkflowStatus,
  statusTone,
} from '@/lib/agreements/workflow';

type Person = {
  id: string;
  fullName: string | null;
  email: string;
  phone?: string | null;
};

type Signature = {
  id: string;
  role: string;
  signedAt: string;
  consentText: string | null;
  checksum: string | null;
  signer: {
    id: string;
    fullName: string | null;
    email: string;
  };
};

type TransactionRecord = {
  id: string;
  type: string;
  status: string;
  amount: number;
  createdAt: string;
};

type AgentAgreement = {
  id: string;
  type: 'rental' | 'sale' | 'short_let' | 'share';
  status: string;
  createdAt: string;
  updatedAt: string;
  startDate: string | null;
  endDate: string | null;
  rentAmount: number;
  rentPeriod: string | null;
  cautionDeposit: number | null;
  serviceCharge: number | null;
  noticePeriodDays: number;
  specialClauses: string | null;
  templateVars: unknown;
  riskTier: string | null;
  jurisdictionState: string | null;
  governingStatute: string | null;
  landlordSignedAt: string | null;
  tenantSignedAt: string | null;
  listing: {
    id: string;
    title: string;
    address: string;
    area: string;
    state: string;
    listingType: string;
    price: number;
    pricePeriod: string | null;
    owner: Person;
  };
  landlord: Person;
  tenant: Person;
  agent: Person | null;
  signatures: Signature[];
  transactions: TransactionRecord[];
};

type DetailTab =
  | 'overview'
  | 'extraction'
  | 'parties'
  | 'approvals'
  | 'signatures'
  | 'versions'
  | 'activity';

const TABS: Array<{ id: DetailTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'extraction', label: 'Extracted data' },
  { id: 'parties', label: 'Parties' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'signatures', label: 'Signatures' },
  { id: 'versions', label: 'Versions' },
  { id: 'activity', label: 'Audit trail' },
];

const EXTRACTION_LABELS: Record<string, string> = {
  title: 'Agreement title',
  agreementType: 'Agreement type',
  reference: 'Agreement reference',
  propertyAddress: 'Property address',
  propertyIdentifier: 'Property identifier',
  landlordName: 'Landlord / owner',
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

const DETAIL_LABELS: Record<string, string> = {
  rentAmount: 'Rent / consideration',
  rentPeriod: 'Payment frequency',
  securityDeposit: 'Security deposit',
  serviceCharge: 'Service charge',
  commencementDate: 'Commencement date',
  expirationDate: 'Expiration date',
  noticePeriodDays: 'Notice period (days)',
  renewalTerms: 'Renewal terms',
  terminationTerms: 'Termination terms',
  bookingReference: 'Booking reference',
  checkIn: 'Check-in',
  checkOut: 'Check-out',
  occupants: 'Occupants',
  nightlyRate: 'Nightly rate',
  amountPaid: 'Amount paid',
  outstandingBalance: 'Outstanding balance',
  damageDeposit: 'Damage deposit',
  cleaningFee: 'Cleaning fee',
  cancellationPolicy: 'Cancellation and refund policy',
  houseRules: 'House rules',
  checkInInstructions: 'Check-in instructions',
  damageLiability: 'Damage and liability',
  extensionTerms: 'Extension terms',
  scopeOfServices: 'Scope of services',
  commissionTerms: 'Commission and fee terms',
  managementResponsibilities: 'Management responsibilities',
  purchasePrice: 'Purchase / offer amount',
  reservationDeposit: 'Reservation deposit',
  paymentTerms: 'Payment terms',
  completionDate: 'Completion date',
  conditionsPrecedent: 'Conditions and due diligence',
  completionRequirements: 'Completion requirements',
  recordDate: 'Record date',
  recordedBy: 'Recorded by',
  conditionSummary: 'Condition summary',
  itemsOrKeys: 'Inventory / keys',
  acknowledgement: 'Acknowledgement',
  linkedRecord: 'Linked record',
  specialClauses: 'Special clauses',
};

function dateLabel(value: string | null | undefined, includeTime = false) {
  if (!value) return '—';
  const date = parseISO(value);
  if (!isValid(date)) return value;
  return format(date, includeTime ? 'd MMM yyyy, HH:mm' : 'd MMM yyyy');
}

function money(amount: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount);
}

function statusLabel(status: AgreementWorkflowStatus) {
  return AGREEMENT_STATUS_LABELS[status];
}

function eventTone(action: string) {
  if (action === 'signed' || action === 'approved') return 'bg-emerald-500';
  if (action === 'cancelled' || action === 'rejected') return 'bg-rose-500';
  if (action === 'issue' || action === 'invite_signatures' || action === 'send_reminder') {
    return 'bg-sky-500';
  }
  if (action === 'submit_review' || action === 'request_correction') return 'bg-amber-500';
  return 'bg-zinc-400';
}

function workflowStep(status: AgreementWorkflowStatus) {
  if (status === 'approved') return 3;
  if (status === 'issued' || status === 'awaiting_signature' || status === 'partially_signed') {
    return 4;
  }
  if (status === 'executed') return 5;
  if (
    status === 'pending_review' ||
    status === 'pending_legal_review' ||
    status === 'pending_owner_approval' ||
    status === 'pending_company_approval' ||
    status === 'extraction_review'
  ) {
    return 2;
  }
  return 1;
}

export default function AgentAgreementDetailClient({
  agreement,
  initialTab,
}: {
  agreement: AgentAgreement;
  initialTab?: string;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const { toast } = useToast();
  const vars = getTemplateVars(agreement.templateVars);
  const workflow = getAgreementWorkflow(agreement.templateVars);
  const type = findAgreementType(stringFrom(vars.agreementTypeId));
  const status = resolveWorkflowStatus({
    status: agreement.status,
    templateVars: agreement.templateVars,
    signatures: agreement.signatures,
  });
  const sourceDocument = isRecord(vars.sourceDocument) ? vars.sourceDocument : {};
  const sourceUrl = stringFrom(sourceDocument.url);
  const sourceName = stringFrom(sourceDocument.name);
  const details = isRecord(vars.details) ? vars.details : {};
  const supportingDocuments = Array.isArray(vars.supportingDocuments)
    ? vars.supportingDocuments.filter(isRecord)
    : [];
  const tab =
    TABS.find((candidate) => candidate.id === initialTab)?.id ?? 'overview';
  const [activeTab, setActiveTab] = useState<DetailTab>(tab);
  const [previewMode, setPreviewMode] = useState<'original' | 'generated'>(
    status !=='executed' && sourceUrl ? 'original' : 'generated'
  );
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [busy, setBusy] = useState('');
  const [dialogAction, setDialogAction] = useState<
    'request_correction' | 'cancel' | null
  >(null);
  const [actionNote, setActionNote] = useState('');
  const title =
    stringFrom(vars.agreementTitle) ||
    `${type?.label ?? agreement.type.replace(/_/g, ' ')} · ${agreement.listing.title}`;
  const reference =
    stringFrom(vars.reference) ||
    stringFrom(vars.agreementReference) ||
    `AGR-${agreement.id.slice(0, 8).toUpperCase()}`;
  const signatureTarget = Math.max(
    type?.signatureRoles.length ?? 2,
    workflow.signatories.length,
    agreement.signatures.length
  );
  const signatureProgress = Math.min(
    100,
    Math.round((agreement.signatures.length / Math.max(1, signatureTarget)) * 100)
  );
  const previewUrl =
    previewMode === 'original' && sourceUrl
      ? `${sourceUrl}${/\.pdf($|\?)/i.test(sourceName) || sourceUrl.includes('.pdf') ? `#page=${previewPage}&zoom=${previewZoom}` : ''}`
      : `/api/agreements/${agreement.id}/pdf?preview=1#zoom=${previewZoom}`;
  const currentStep = workflowStep(status);

  const events = useMemo(() => {
    const stored = workflow.timeline;
    const base =
      stored.length > 0
        ? stored
        : [
            {
              id: 'created',
              action: 'created',
              label: 'Agreement created',
              at: agreement.createdAt,
            },
          ];
    return [...base].sort(
      (left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()
    );
  }, [agreement.createdAt, workflow.timeline]);

  const runWorkflow = async (
    action:
      | 'submit_review'
      | 'issue'
      | 'send_reminder'
      | 'request_correction'
      | 'cancel',
    note?: string
  ) => {
    setBusy(action);
    try {
      const response = await fetch(`/api/agreements/${agreement.id}/workflow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The workflow action failed.');
      toast({
        title: 'Agreement updated',
        description:
          action === 'submit_review'
            ? 'The agreement is now with the required reviewer.'
            : action === 'issue'
              ? 'Signature invitations were prepared.'
              : 'The workflow and audit trail were updated.',
      });
      setDialogAction(null);
      setActionNote('');
      router.refresh();
    } catch (error) {
      toast({
        title: 'Action failed',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setBusy('');
    }
  };

  const downloadDocument = () => {
    if (status==='executed') {window.location.assign('/api/agreements/'+agreement.id+'/pdf');return;}
    if (previewMode === 'original' && sourceUrl) {
      window.open(sourceUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    window.open(`/api/agreements/${agreement.id}/pdf?preview=1`, '_blank');
  };

  const copySigningLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/dashboard/tenant/agreements/${agreement.id}/sign`
      );
      toast({
        title: 'Signing link copied',
        description: 'Share it only with a required contracting party.',
      });
    } catch {
      toast({
        title: 'Could not copy link',
        description: 'Copy the address from the browser instead.',
        variant: 'destructive',
      });
    }
  };

  const extractedFields = Object.entries(workflow.extraction?.fields ?? {}).filter(
    ([, value]) => Boolean(value)
  );
  const detailFields = Object.entries(details)
    .filter(
      ([key, value]) =>
        !['specialClauses', 'terminationTerms'].includes(key) &&
        typeof value === 'string' &&
        Boolean(value)
    )
    .map(([key, value]) => [key, String(value)] as [string, string]);

  return (
    <div className="space-y-5">
      <header>
        <Link href="/dashboard/agent/agreements" className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary"><ArrowLeft size={15}/>{copyText('operations.backToAgreements')}</Link>

        <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusTone(status)}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" />
                {statusLabel(status)}
              </span>
              <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300">
                {findCategory(type?.category ?? 'tenancy')?.shortLabel ?? agreement.type}
              </span>
              <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium capitalize text-zinc-600 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300">
                {type?.classification ?? 'contractual'}
              </span>
            </div>
            <h1 className="mt-2 text-balance text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              {title}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{agreement.listing.title}</span>
              <span aria-hidden="true">·</span>
              <span>{agreement.tenant.fullName || agreement.tenant.email}</span>
              <span aria-hidden="true">·</span>
              <span>{copyText('common.created')} {dateLabel(agreement.createdAt)}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild><Link href={'/dashboard/agent/agreements/'+agreement.id+'/sign'}>Document and signatures</Link></Button>
            {['draft', 'extraction_review'].includes(status) ? (
              <Button
                type="button"
                variant="outline"
                className="border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
                onClick={() =>
                  router.push(`/dashboard/agent/agreements/new?edit=${agreement.id}`)
                }
              >
                <PenLine className="h-4 w-4" />
                Edit draft
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="border-zinc-200 bg-white text-zinc-800 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
              onClick={downloadDocument}
            >
              <Download className="h-4 w-4" />
              {copyText('common.download')}
            </Button>
            {['draft', 'extraction_review'].includes(status) ? (
              <Button
                type="button"
                onClick={() => void runWorkflow('submit_review')}
                disabled={Boolean(busy)}
              >
                {busy === 'submit_review' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {copyText('workspace.submitForReview')}
              </Button>
            ) : status === 'approved' ? (
              <Button
                type="button"
                onClick={() => void runWorkflow('issue')}
                disabled={Boolean(busy)}
              >
                {busy === 'issue' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Issue for signature
              </Button>
            ) : (
              <Button
                type="button"
                className="bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                onClick={() => setActiveTab('signatures')}
              >
                <PenLine className="h-4 w-4" />
                Track signatures
              </Button>
            )}
          </div>
        </div>
      </header>

      <section
        aria-label="Agreement workflow stage"
        className="rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-white/[0.08] dark:bg-zinc-900"
      >
        <ol className="grid gap-2 sm:grid-cols-5">
          {[
            ['Created', 'Document record opened'],
            ['Review', 'Required review route'],
            ['Approved', 'Authority recorded'],
            ['Issue', 'Signature invitations'],
            ['Executed', 'All required signatures'],
          ].map(([label, description], index) => {
            const stepNumber = index + 1;
            const complete = currentStep > stepNumber || status === 'executed';
            const active = currentStep === stepNumber;
            return (
              <li key={label} className="relative flex items-start gap-2.5">
                {index > 0 ? (
                  <span
                    className={`absolute -left-1 top-3 hidden h-px w-2 sm:block ${
                      complete ? 'bg-emerald-400' : 'bg-zinc-200 dark:bg-white/10'
                    }`}
                  />
                ) : null}
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] font-semibold ${
                    complete
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-zinc-200 text-zinc-400 dark:border-white/10'
                  }`}
                >
                  {complete ? <Check className="h-3 w-3" /> : stepNumber}
                </span>
                <span>
                  <span
                    className={`block text-[11px] font-semibold ${
                      active || complete
                        ? 'text-zinc-900 dark:text-white'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {label}
                  </span>
                  <span className="mt-0.5 hidden text-[9px] text-zinc-500 lg:block dark:text-zinc-400">
                    {description}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900">
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-3 py-2.5 dark:border-white/[0.08]">
            <div className="flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => sourceUrl && setPreviewMode('original')}
                disabled={!sourceUrl}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                  previewMode === 'original'
                    ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-white'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('generated')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  previewMode === 'generated'
                    ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-white'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Platform document
              </button>
            </div>
            <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-white/10" />
            <button
              type="button"
              onClick={() => setPreviewPage((page) => Math.max(1, page - 1))}
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
              aria-label={copyText('common.previousPage')}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              {copyText('common.page')} {previewPage}
            </span>
            <button
              type="button"
              onClick={() => setPreviewPage((page) => page + 1)}
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
              aria-label={copyText('common.nextPage')}
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-white/10" />
            <button
              type="button"
              onClick={() => setPreviewZoom((zoom) => Math.max(60, zoom - 10))}
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              {previewZoom}%
            </span>
            <button
              type="button"
              onClick={() => setPreviewZoom((zoom) => Math.min(160, zoom + 10))}
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={downloadDocument}
              className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              {copyText('common.download')}
            </button>
          </div>
          <div className="h-[620px] overflow-auto bg-zinc-100/70 p-4 dark:bg-zinc-950/70">
            {previewMode === 'original' && !sourceUrl ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <FileText className="h-10 w-10 text-zinc-300 dark:text-zinc-600" />
                <p className="mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  No external source document
                </p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                  This agreement was created from a platform template. Open the generated
                  document to review its terms.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4 border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900"
                  onClick={() => setPreviewMode('generated')}
                >
                  Open generated document
                </Button>
              </div>
            ) : (
              <iframe
                key={previewUrl}
                src={previewUrl}
                title={`${previewMode === 'original' ? sourceName : title} preview`}
                className="h-full min-h-[590px] w-full rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-white/[0.08]"
                style={{ zoom: previewZoom / 100 }}
              />
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Agreement record
              </h2>
              <FileText className="h-4 w-4 text-zinc-400" />
            </div>
            <dl className="mt-4 space-y-3">
              <MetaRow label={copyText('common.reference')} value={reference} mono />
              <MetaRow label="Document type" value={type?.label ?? agreement.type} />
              <MetaRow label="Approval route" value={workflow.approvalRoute} />
              <MetaRow
                label="Current owner"
                value={
                  statusLabel(status) === 'Draft'
                    ? 'Agent workspace'
                    : workflow.approvalRoute === 'legal'
                      ? 'Legal review'
                      : workflow.approvalRoute === 'owner'
                        ? 'Property owner'
                        : workflow.approvalRoute === 'company'
                          ? 'Company management'
                          : 'Responsible reviewer'
                }
              />
              <MetaRow label={copyText('common.expires')} value={dateLabel(agreement.endDate)} />
            </dl>
            <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-700 dark:text-zinc-200">
                  Signature progress
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {agreement.signatures.length} of {signatureTarget}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${signatureProgress}%` }}
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Available actions
            </h2>
            <div className="mt-3 space-y-1">
              {['draft', 'extraction_review'].includes(status) ? (
                <QuickAction
                  icon={<Send className="h-3.5 w-3.5" />}
                  label={copyText('workspace.submitForReview')}
                  note={`Route to ${workflow.approvalRoute} review`}
                  onClick={() => void runWorkflow('submit_review')}
                  disabled={Boolean(busy)}
                />
              ) : status === 'approved' ? (
                <QuickAction
                  icon={<Send className="h-3.5 w-3.5" />}
                  label="Issue for signature"
                  note="Invite required contracting parties"
                  onClick={() => void runWorkflow('issue')}
                  disabled={Boolean(busy)}
                />
              ) : ['awaiting_signature', 'partially_signed', 'issued'].includes(status) ? (
                <QuickAction
                  icon={<RefreshCcw className="h-3.5 w-3.5" />}
                  label="Send signature reminder"
                  note="Record a reminder in the audit trail"
                  onClick={() => void runWorkflow('send_reminder')}
                  disabled={Boolean(busy)}
                />
              ) : null}
              <QuickAction
                icon={<Copy className="h-3.5 w-3.5" />}
                label="Copy signing link"
                note="For a required contracting party"
                onClick={() => void copySigningLink()}
              />
              {!['cancelled', 'expired', 'executed', 'superseded'].includes(status) ? (
                <QuickAction
                  icon={<AlertCircle className="h-3.5 w-3.5" />}
                  label={copyText('workflow.correction')}
                  note="Return to extraction review"
                  onClick={() => setDialogAction('request_correction')}
                />
              ) : null}
              {['executed', 'expired'].includes(status) ? (
                <QuickAction
                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                  label="Renew agreement"
                  note="Start a new term with existing parties"
                  onClick={() =>
                    router.push(`/dashboard/agent/agreements/new?renewFrom=${agreement.id}`)
                  }
                />
              ) : null}
              {!['cancelled', 'expired', 'executed', 'superseded'].includes(status) ? (
                <QuickAction
                  icon={<Ban className="h-3.5 w-3.5" />}
                  label={copyText('operations.cancelAgreement')}
                  note="Audit history remains available"
                  onClick={() => setDialogAction('cancel')}
                  destructive
                />
              ) : null}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Document integrity
                </h2>
                <p className="mt-1 text-[10px] leading-4 text-zinc-500 dark:text-zinc-400">
                  The original upload is preserved separately from corrected fields and generated
                  versions. Extraction is not legal review or signature verification.
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900">
        <div className="overflow-x-auto border-b border-zinc-200 px-3 dark:border-white/[0.08]">
          <div className="flex min-w-max gap-1" role="tablist" aria-label={copyText('sections.agreementDetails')}>
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activeTab === item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative px-3 py-3 text-xs font-medium transition-colors ${
                  activeTab === item.id
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                {item.label}
                {activeTab === item.id ? (
                  <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-emerald-600" />
                ) : null}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5">
          {activeTab === 'overview' ? (
            <OverviewTab
              agreement={agreement}
              title={title}
              reference={reference}
              workflowRoute={workflow.approvalRoute}
              description={type?.description}
              details={detailFields}
              supportingDocuments={supportingDocuments}
              detailFields={details}
            />
          ) : null}
          {activeTab === 'extraction' ? (
            <ExtractionTab
              mode={workflow.extraction?.mode}
              fields={extractedFields}
              confidence={workflow.extraction?.confidence ?? {}}
              warnings={workflow.extraction?.warnings ?? []}
            />
          ) : null}
          {activeTab === 'parties' ? (
            <PartiesTab
              agreement={agreement}
              roles={type?.signatureRoles ?? []}
              signatories={workflow.signatories}
            />
          ) : null}
          {activeTab === 'approvals' ? (
            <ApprovalsTab
              route={workflow.approvalRoute}
              status={status}
              events={events}
            />
          ) : null}
          {activeTab === 'signatures' ? (
            <SignaturesTab
              workflowSignatories={workflow.signatories}
              signatures={agreement.signatures}
              mode={workflow.signatureMode}
              onReminder={() => void runWorkflow('send_reminder')}
              reminding={busy === 'send_reminder'}
            />
          ) : null}
          {activeTab === 'versions' ? (
            <VersionsTab
              versions={workflow.versions}
              createdAt={agreement.createdAt}
              updatedAt={agreement.updatedAt}
              sourceName={sourceName}
            />
          ) : null}
          {activeTab === 'activity' ? <ActivityTab events={events} /> : null}
        </div>
      </section>

      <Dialog
        open={Boolean(dialogAction)}
        onOpenChange={(open) => {
          if (!open) {
            setDialogAction(null);
            setActionNote('');
          }
        }}
      >
        <DialogContent className="max-w-md dark:border-white/10 dark:bg-zinc-900">
          <DialogHeader>
            <DialogTitle>
              {dialogAction === 'cancel'
                ? 'Cancel this agreement?'
                : 'Request a correction'}
            </DialogTitle>
            <DialogDescription>
              {dialogAction === 'cancel'
                ? 'The agreement leaves its current workflow. Its document and audit history will remain available.'
                : 'The agreement returns to extraction review. Describe the change required and compare it with the original.'}
            </DialogDescription>
          </DialogHeader>
          <label htmlFor="workflow-note">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {dialogAction === 'cancel' ? 'Cancellation note' : 'Correction required'}
            </span>
            <Textarea
              id="workflow-note"
              value={actionNote}
              onChange={(event) => setActionNote(event.target.value)}
              rows={4}
              className="mt-1.5"
              placeholder={
                dialogAction === 'cancel'
                  ? 'Explain why this agreement is being cancelled.'
                  : 'For example: confirm the property address on page 1.'
              }
            />
          </label>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900"
              onClick={() => {
                setDialogAction(null);
                setActionNote('');
              }}
            >
              {copyText('common.back')}
            </Button>
            <Button
              type="button"
              variant={dialogAction === 'cancel' ? 'destructive' : 'default'}
              disabled={
                Boolean(busy) ||
                (dialogAction === 'request_correction' && !actionNote.trim())
              }
              onClick={() => {
                if (!dialogAction) return;
                void runWorkflow(dialogAction, actionNote);
              }}
            >
              {busy ? (
                <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : null}
              {dialogAction === 'cancel' ? copyText('operations.cancelAgreement') : copyText('workflow.correction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetaRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd
        className={`text-right text-[11px] font-semibold capitalize text-zinc-800 dark:text-zinc-200 ${mono ? 'font-mono text-[10px]' : ''}`}
      >
        {value}
      </dd>
    </div>
  );
}

function QuickAction({
  icon,
  label,
  note,
  onClick,
  destructive,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  note: string;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
        destructive
          ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
          : 'text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/60'
      }`}
    >
      <span className="mt-0.5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold">{label}</span>
        <span className="mt-0.5 block text-[9px] leading-4 text-zinc-500 dark:text-zinc-400">
          {note}
        </span>
      </span>
    </button>
  );
}

function OverviewTab({
  agreement,
  title,
  reference,
  workflowRoute,
  description,
  details,
  detailFields,
  supportingDocuments,
}: {
  agreement: AgentAgreement;
  title: string;
  reference: string;
  workflowRoute: string;
  description?: string;
  details: Array<[string, string]>;
  detailFields: Record<string, unknown>;
  supportingDocuments: Array<Record<string, unknown>>;
}) {
  const copyText = useTranslations();

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]">
      <div className="space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Agreement summary</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-600 dark:text-zinc-400">
            {description ||
              'The agreement record ties contractual terms, property context, approvals and signatures together.'}
          </p>
        </div>
        <dl className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
          {[
            ['Title', title],
            ['Reference', reference],
            ['Agreement amount', money(agreement.rentAmount)],
            ['Payment period', agreement.rentPeriod || 'Not specified'],
            ['Commencement', dateLabel(agreement.startDate)],
            ['Expiration', dateLabel(agreement.endDate)],
            ['Approval route', workflowRoute],
            [
              'Special clauses',
              stringFrom(detailFields.specialClauses) || agreement.specialClauses || 'None recorded',
            ],
          ].map(([label, value]) => (
            <div
              key={label}
              className="grid gap-1 px-3 py-2.5 sm:grid-cols-[160px_1fr]"
            >
              <dt className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                {label}
              </dt>
              <dd className="text-xs text-zinc-800 dark:text-zinc-200">{value}</dd>
            </div>
          ))}
        </dl>

        {details.length ? (
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
              Configured terms
            </h3>
            <dl className="mt-2 grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {details.slice(0, 12).map(([key, value]) => (
                <div key={key}>
                  <dt className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    {DETAIL_LABELS[key] ?? key.replace(/_/g, ' ')}
                  </dt>
                  <dd className="mt-0.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
      <div className="space-y-4">
        <section className="rounded-lg border border-zinc-200 p-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-zinc-500" />
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
              Associated property
            </h3>
          </div>
          <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">
            {agreement.listing.title}
          </p>
          <p className="mt-1 flex items-start gap-1 text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">
            <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
            {agreement.listing.address}, {agreement.listing.area}, {agreement.listing.state}
          </p>
          <Link
            href={`/dashboard/agent/properties/${agreement.listing.id}`}
            className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
          >
            Open property <ArrowRight className="h-3 w-3" />
          </Link>
        </section>
        <section className="rounded-lg border border-zinc-200 p-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <CircleDollarSign className="h-4 w-4 text-zinc-500" />
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
              Transaction context
            </h3>
          </div>
          <p className="mt-3 text-xs capitalize text-zinc-700 dark:text-zinc-300">
            {stringFrom(detailFields.transactionType) || agreement.listing.listingType.replace(/_/g, ' ')}
          </p>
          <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
            {agreement.transactions.length
              ? `${agreement.transactions.length} linked payment record${agreement.transactions.length === 1 ? '' : 's'}`
              : 'No linked payment record'}
          </p>
        </section>
        <section className="rounded-lg border border-zinc-200 p-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-zinc-500" />
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
              {copyText('workflow.supporting')}
            </h3>
          </div>
          {supportingDocuments.length ? (
            <div className="mt-3 space-y-2">
              {supportingDocuments.map((document, index) => (
                <a
                  key={`${stringFrom(document.id)}-${index}`}
                  href={stringFrom(document.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 text-[11px] text-zinc-700 hover:text-emerald-700 hover:underline dark:text-zinc-300 dark:hover:text-emerald-300"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{stringFrom(document.name, 'Supporting file')}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-[10px] text-zinc-500 dark:text-zinc-400">No files attached.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function ExtractionTab({
  mode,
  fields,
  confidence,
  warnings,
}: {
  mode?: string;
  fields: Array<[string, string]>;
  confidence: Record<string, number>;
  warnings: string[];
}) {
  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Extracted information
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-600 dark:text-zinc-400">
            Extracted values are separate from the original upload. Corrected and verified states
            are recorded in the workflow.
          </p>
        </div>
        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[10px] font-semibold capitalize text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          {mode || 'Manual entry'}
        </span>
      </div>
      {warnings.length ? (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] leading-5 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}
      {fields.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([key, value]) => {
            const score = confidence[key] || 0;
            return (
              <div
                key={key}
                className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                    {EXTRACTION_LABELS[key] ?? key.replace(/_/g, ' ')}
                  </p>
                  {score ? (
                    <span className="text-[9px] font-medium text-zinc-400">
                      {Math.round(score * 100)}%
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-xs font-medium leading-5 text-zinc-800 dark:text-zinc-200">
                  {value}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-5 rounded-lg border border-dashed border-zinc-200 px-5 py-10 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          This agreement uses platform template data. No OCR extraction was recorded.
        </div>
      )}
    </div>
  );
}

function PartiesTab({
  agreement,
  roles,
  signatories,
}: {
  agreement: AgentAgreement;
  roles: string[];
  signatories: ReturnType<typeof getAgreementWorkflow>['signatories'];
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
        Contracting parties and signatories
      </h2>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        Principal roles, creator responsibility and signing authority remain distinct.
      </p>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <PersonCard
          role={roles[0] || 'Landlord / property owner'}
          person={agreement.landlord}
          signedAt={agreement.landlordSignedAt}
        />
        <PersonCard
          role={roles[1] || 'Tenant / renter'}
          person={agreement.tenant}
          signedAt={agreement.tenantSignedAt}
        />
        <PersonCard
          role="Created by / facilitator"
          person={agreement.agent}
          note="Not an automatic signatory"
        />
        {signatories.slice(2).map((signatory, index) => (
          <div
            key={`${signatory.role}-${index}`}
            className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]"
          >
            <p className="text-[10px] font-medium uppercase tracking-[0.05em] text-zinc-500 dark:text-zinc-400">
              {signatory.role}
            </p>
            <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">
              {signatory.name || 'Additional signatory'}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {signatory.email || 'Email not recorded'}
            </p>
            <p className="mt-2 text-[10px] capitalize text-zinc-500 dark:text-zinc-400">
              {signatory.status.replace(/_/g, ' ')}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-white/[0.08]">
        {[
          ['Created by', agreement.agent?.fullName || 'Agent workspace'],
          ['Uploaded by', agreement.agent?.fullName || 'Agent workspace'],
          ['Prepared by', agreement.agent?.fullName || 'Platform / uploaded source'],
          ['Reviewed by', signatories.find((item) => item.status === 'signed')?.name || 'Pending'],
          ['Approved by', 'Recorded in approval history'],
          ['Issued by', 'Recorded in activity trail'],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
            <p className="mt-0.5 text-xs font-medium text-zinc-800 dark:text-zinc-200">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PersonCard({
  role,
  person,
  signedAt,
  note,
}: {
  role: string;
  person: Person | null;
  signedAt?: string | null;
  note?: string;
}) {
  const copyText = useTranslations();

  return (
    <div className="rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.05em] text-zinc-500 dark:text-zinc-400">
          {role}
        </p>
        {signedAt ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : null}
      </div>
      <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">
        {person?.fullName || person?.email || copyText('common.notAssigned')}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{person?.email || '—'}</p>
      {person?.phone ? (
        <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">{person.phone}</p>
      ) : null}
      <p className="mt-2 text-[10px] text-zinc-500 dark:text-zinc-400">
        {signedAt ? `Signed ${dateLabel(signedAt, true)}` : note || 'Not signed'}
      </p>
    </div>
  );
}

function ApprovalsTab({
  route,
  status,
  events,
}: {
  route: string;
  status: AgreementWorkflowStatus;
  events: Array<{ id: string; action: string; label: string; note?: string; actorName?: string; at: string }>;
}) {
  const approvalEvents = events.filter((event) =>
    ['submit_review', 'approve', 'request_correction', 'created', 'uploaded'].includes(
      event.action
    )
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Approval route</h2>
        <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
          The required route is determined by the agreement family and cannot be bypassed by the
          creator.
        </p>
        <div className="mt-4 space-y-2">
          {[
            ['Review', 'Document and extracted information checked'],
            [
              'Authority',
              route === 'legal'
                ? 'Authorised legal reviewer'
                : route === 'owner'
                  ? 'Property owner'
                  : route === 'company'
                    ? 'Company management'
                    : route === 'review'
                      ? 'Authorised reviewer'
                      : 'Agent mandate',
            ],
            ['Issue', 'Only after mandatory approval is recorded'],
          ].map(([label, detail], index) => (
            <div
              key={label}
              className="flex items-start gap-2.5 rounded-lg border border-zinc-200 p-3 dark:border-white/[0.08]"
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold ${
                  index === 0 && status !== 'draft'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300'
                }`}
              >
                {index === 0 && status !== 'draft' ? (
                  <Check className="h-3 w-3" />
                ) : (
                  index + 1
                )}
              </span>
              <span>
                <span className="block text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                  {label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500 dark:text-zinc-400">
                  {detail}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Approval history</h2>
        {approvalEvents.length ? (
          <div className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
            {approvalEvents.map((event) => (
              <div key={event.id} className="flex gap-3 px-3 py-3">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${eventTone(event.action)}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {event.label}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                    {dateLabel(event.at, true)}
                    {event.actorName ? ` · ${event.actorName}` : ''}
                  </p>
                  {event.note ? (
                    <p className="mt-1 text-[10px] leading-4 text-zinc-500 dark:text-zinc-400">
                      {event.note}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
            No approval events recorded yet.
          </div>
        )}
      </div>
    </div>
  );
}

function SignaturesTab({
  workflowSignatories,
  signatures,
  mode,
  onReminder,
  reminding,
}: {
  workflowSignatories: ReturnType<typeof getAgreementWorkflow>['signatories'];
  signatures: Signature[];
  mode: string;
  onReminder: () => void;
  reminding: boolean;
}) {
  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Signature tracking
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {mode === 'parallel' ? 'Parallel' : 'Sequential'} signing · timestamps and consent are
            retained separately.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900"
          onClick={onReminder}
          disabled={reminding}
        >
          {reminding ? (
            <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <RefreshCcw className="h-4 w-4" />
          )}
          Send reminder
        </Button>
      </div>
      {workflowSignatories.length ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {workflowSignatories.map((signatory, index) => {
            const actual = signatures.find(
              (signature) =>
                signature.signer.id === signatory.id ||
                (signature.role === 'landlord' && index === 0) ||
                (signature.role === 'tenant' && index === 1)
            );
            return (
              <div
                key={`${signatory.role}-${index}`}
                className="rounded-lg border border-zinc-200 p-3.5 dark:border-white/[0.08]"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                      actual
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {actual ? <Check className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-medium uppercase tracking-[0.05em] text-zinc-500 dark:text-zinc-400">
                      {signatory.role}
                    </p>
                    <p className="mt-1 truncate text-xs font-semibold text-zinc-900 dark:text-white">
                      {actual?.signer.fullName || signatory.name || 'Signatory'}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                      {actual?.signer.email || signatory.email || 'No email recorded'}
                    </p>
                    <p className="mt-2 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                      {actual
                        ? `Signed ${dateLabel(actual.signedAt, true)}`
                        : signatory.status.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-dashed border-zinc-200 px-4 py-8 text-center text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          Signatories will appear here after the agreement is issued.
        </div>
      )}
    </div>
  );
}

function VersionsTab({
  versions,
  createdAt,
  updatedAt,
  sourceName,
}: {
  versions: ReturnType<typeof getAgreementWorkflow>['versions'];
  createdAt: string;
  updatedAt: string;
  sourceName: string;
}) {
  const timelineVersions =
    versions.length > 0
      ? versions
      : [
          {
            version: 1,
            label: sourceName ? 'Original upload' : 'Platform-generated draft',
            createdAt,
            createdBy: undefined,
          },
        ];
  return (
    <div>
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Version history</h2>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        Edits create tracked versions without overwriting the original uploaded file.
      </p>
      <div className="mt-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
        {[...timelineVersions].reverse().map((version) => (
          <div key={version.version} className="flex items-start gap-3 px-3 py-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {version.version}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {version.label}
              </p>
              <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                {dateLabel(version.createdAt, true)}
                {version.createdBy ? ` · ${version.createdBy}` : ''}
              </p>
            </div>
            {version.version === timelineVersions[timelineVersions.length - 1].version ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200">
                Current
              </span>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10px] text-zinc-500 dark:text-zinc-400">
        Last record update: {dateLabel(updatedAt, true)}
      </p>
    </div>
  );
}

function ActivityTab({
  events,
}: {
  events: Array<{ id: string; action: string; label: string; note?: string; actorName?: string; at: string }>;
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Activity and audit trail</h2>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        Workflow actions, reviews and signatures are retained in sequence.
      </p>
      <ol className="mt-5">
        {events.map((event, index) => (
          <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
            {index < events.length - 1 ? (
              <span className="absolute left-[7px] top-4 h-full w-px bg-zinc-200 dark:bg-white/10" />
            ) : null}
            <span
              className={`relative z-10 mt-1 h-3.5 w-3.5 shrink-0 rounded-full ring-4 ring-white dark:ring-zinc-900 ${eventTone(event.action)}`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {event.label}
              </p>
              <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                {dateLabel(event.at, true)}
                {event.actorName ? ` · ${event.actorName}` : ''}
              </p>
              {event.note ? (
                <p className="mt-1 text-[11px] leading-5 text-zinc-600 dark:text-zinc-300">
                  {event.note}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
