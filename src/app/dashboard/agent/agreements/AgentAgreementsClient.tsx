'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  FolderOpen,
  MoreHorizontal,
  PenLine,
  RefreshCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { AgentEmptyState, AgentPageHeader, PrimaryAction } from '../_lib/agent-ui';
import {
  AGREEMENT_CATEGORIES,
  AGREEMENT_STATUS_LABELS,
  AGREEMENT_TYPES,
  categoryForAgreementType,
  findAgreementType,
  findCategory,
  isRecord,
  stringFrom,
  type AgreementCategoryId,
  type AgreementWorkflowStatus,
} from '@/lib/agreements/catalog';
import {
  getAgreementWorkflow,
  getTemplateVars,
  resolveWorkflowStatus,
  statusNeedsAction,
  statusNeedsSignature,
  statusTone,
} from '@/lib/agreements/workflow';

interface AgreementPerson {
  id: string;
  fullName: string | null;
  email: string;
}

interface AgreementSignature {
  id: string;
  role: string;
  signedAt: string | null;
}

interface AgreementRecord {
  id: string;
  type: 'rental' | 'sale' | 'short_let' | 'share';
  status: string;
  createdAt: string;
  updatedAt: string;
  endDate: string | null;
  templateVars: unknown;
  listing: {
    id: string;
    title: string;
    address: string;
    area: string;
    state: string;
    listingType: string;
  };
  landlord: AgreementPerson | null;
  tenant: AgreementPerson | null;
  agent: AgreementPerson | null;
  signatures: AgreementSignature[];
}

interface DisplayAgreement extends AgreementRecord {
  title: string;
  reference: string;
  typeId: string;
  typeLabel: string;
  category: AgreementCategoryId;
  transactionType: string;
  dealReference: string;
  workflowStatus: AgreementWorkflowStatus;
  signatureCount: number;
  expectedSignatures: number;
  signingProgress: number;
  sourceUrl: string;
  sourceName: string;
}

type FilterState = {
  search: string;
  status: 'all' | AgreementWorkflowStatus;
  category: 'all' | AgreementCategoryId;
  type: string;
  property: string;
  client: string;
  transactionType: string;
  signing: 'all' | 'outstanding' | 'partial' | 'complete';
  createdFrom: string;
  createdTo: string;
  expiresFrom: string;
  expiresTo: string;
};

const EMPTY_FILTERS: FilterState = {
  search: '',
  status: 'all',
  category: 'all',
  type: 'all',
  property: 'all',
  client: 'all',
  transactionType: 'all',
  signing: 'all',
  createdFrom: '',
  createdTo: '',
  expiresFrom: '',
  expiresTo: '',
};

function readableDate(value: string | null | undefined, includeTime = false) {
  if (!value) return '—';
  const date = parseISO(value);
  if (!isValid(date)) return '—';
  return format(date, includeTime ? 'd MMM yyyy, HH:mm' : 'd MMM yyyy');
}

function typeLabelForLegacy(type: AgreementRecord['type']) {
  return {
    rental: 'Tenancy / lease',
    sale: 'Sales & purchase',
    short_let: 'Short-let',
    share: 'Shared occupation',
  }[type];
}

function createDisplayAgreement(agreement: AgreementRecord): DisplayAgreement {
  const vars = getTemplateVars(agreement.templateVars);
  const configuredType = findAgreementType(stringFrom(vars.agreementTypeId));
  const typeId = configuredType?.id ?? agreement.type;
  const category = categoryForAgreementType(typeId, agreement.type);
  const workflow = getAgreementWorkflow(agreement.templateVars);
  const workflowStatus = resolveWorkflowStatus({
    status: agreement.status,
    templateVars: agreement.templateVars,
    signatures: agreement.signatures,
  });
  const signatureCount = agreement.signatures.filter((signature) => signature.signedAt).length;
  const expectedSignatures = Math.max(
    configuredType?.signatureRoles.length ?? 2,
    workflow.signatories.length,
    signatureCount
  );
  const sourceDocument = isRecord(vars.sourceDocument) ? vars.sourceDocument : {};

  return {
    ...agreement,
    title:
      stringFrom(vars.agreementTitle) ||
      `${configuredType?.label ?? typeLabelForLegacy(agreement.type)} · ${agreement.listing.title}`,
    reference:
      stringFrom(vars.reference) ||
      stringFrom(vars.agreementReference) ||
      `AGR-${agreement.id.slice(0, 8).toUpperCase()}`,
    typeId,
    typeLabel: configuredType?.label ?? typeLabelForLegacy(agreement.type),
    category,
    transactionType:
      stringFrom(vars.transactionType) || configuredType?.transactionType || agreement.type,
    dealReference: stringFrom(vars.dealId),
    workflowStatus,
    signatureCount,
    expectedSignatures,
    signingProgress:
      expectedSignatures > 0 ? Math.min(100, Math.round((signatureCount / expectedSignatures) * 100)) : 0,
    sourceUrl: stringFrom(sourceDocument.url),
    sourceName: stringFrom(sourceDocument.name),
  };
}

function StatusPill({ status }: { status: AgreementWorkflowStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusTone(status)}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" aria-hidden="true" />
      {AGREEMENT_STATUS_LABELS[status]}
    </span>
  );
}

function SigningProgress({
  signed,
  total,
  progress,
}: {
  signed: number;
  total: number;
  progress: number;
}) {
  return (
    <div className="min-w-[104px]">
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="font-medium text-zinc-700 dark:text-zinc-200">
          {signed}/{total}
        </span>
        <span className="text-zinc-500 dark:text-zinc-400">{progress}%</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

export default function AgentAgreementsClient({
  agreements,
}: {
  agreements: AgreementRecord[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<DisplayAgreement | null>(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const displayAgreements = useMemo(
    () => agreements.map(createDisplayAgreement),
    [agreements]
  );

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    const createdFrom = filters.createdFrom
      ? new Date(`${filters.createdFrom}T00:00:00`).getTime()
      : null;
    const createdTo = filters.createdTo
      ? new Date(`${filters.createdTo}T23:59:59`).getTime()
      : null;
    const expiresFrom = filters.expiresFrom
      ? new Date(`${filters.expiresFrom}T00:00:00`).getTime()
      : null;
    const expiresTo = filters.expiresTo
      ? new Date(`${filters.expiresTo}T23:59:59`).getTime()
      : null;

    return displayAgreements.filter((agreement) => {
      const haystack = [
        agreement.title,
        agreement.reference,
        agreement.typeLabel,
        agreement.listing.title,
        agreement.listing.address,
        agreement.tenant?.fullName,
        agreement.landlord?.fullName,
        agreement.agent?.fullName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (query && !haystack.includes(query)) return false;
      if (filters.status !== 'all' && agreement.workflowStatus !== filters.status) return false;
      if (filters.category !== 'all' && agreement.category !== filters.category) return false;
      if (filters.type !== 'all' && agreement.typeId !== filters.type) return false;
      if (filters.property !== 'all' && agreement.listing.id !== filters.property) return false;
      if (
        filters.client !== 'all' &&
        agreement.tenant?.id !== filters.client &&
        agreement.landlord?.id !== filters.client
      ) {
        return false;
      }
      if (
        filters.transactionType !== 'all' &&
        agreement.transactionType !== filters.transactionType
      ) {
        return false;
      }
      if (filters.signing === 'complete' && agreement.signingProgress < 100) return false;
      if (filters.signing === 'partial' && (agreement.signingProgress <= 0 || agreement.signingProgress >= 100)) {
        return false;
      }
      if (
        filters.signing === 'outstanding' &&
        agreement.signingProgress >= 100
      ) {
        return false;
      }
      const createdAt = new Date(agreement.createdAt).getTime();
      if (createdFrom && createdAt < createdFrom) return false;
      if (createdTo && createdAt > createdTo) return false;
      const expiration = agreement.endDate ? new Date(agreement.endDate).getTime() : null;
      if (expiresFrom && (!expiration || expiration < expiresFrom)) return false;
      if (expiresTo && (!expiration || expiration > expiresTo)) return false;
      return true;
    });
  }, [displayAgreements, filters]);

  const statusCounts = useMemo(() => {
    return displayAgreements.reduce<Record<AgreementWorkflowStatus, number>>(
      (counts, agreement) => {
        counts[agreement.workflowStatus] += 1;
        return counts;
      },
      Object.fromEntries(
        Object.keys(AGREEMENT_STATUS_LABELS).map((status) => [status, 0])
      ) as Record<AgreementWorkflowStatus, number>
    );
  }, [displayAgreements]);

  const properties = useMemo(
    () =>
      Array.from(
        new Map(
          displayAgreements.map((agreement) => [
            agreement.listing.id,
            { id: agreement.listing.id, label: agreement.listing.title },
          ])
        ).values()
      ),
    [displayAgreements]
  );
  const clients = useMemo(
    () =>
      Array.from(
        new Map(
          displayAgreements
            .flatMap((agreement) => [agreement.landlord, agreement.tenant])
            .filter((person): person is AgreementPerson => Boolean(person))
            .map((person) => [
              person.id,
              { id: person.id, label: person.fullName || person.email },
            ])
        ).values()
      ),
    [displayAgreements]
  );
  const transactionTypes = useMemo(
    () => Array.from(new Set(displayAgreements.map((agreement) => agreement.transactionType))),
    [displayAgreements]
  );

  const needsAction = displayAgreements.filter((agreement) =>
    statusNeedsAction(agreement.workflowStatus)
  ).length;
  const awaitingSignature = displayAgreements.filter((agreement) =>
    statusNeedsSignature(agreement.workflowStatus)
  ).length;
  const executed = statusCounts.executed;
  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) =>
      (key === 'search' && value) ||
      (key !== 'search' && value && value !== 'all')
  ).length;

  const patchFilters = <Key extends keyof FilterState>(key: Key, value: FilterState[Key]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const openAgreement = (agreement: DisplayAgreement) => {
    setCorrectionOpen(false);
    setCorrectionNote('');
    setSelected(agreement);
  };

  const runWorkflow = async (
    action:
      | 'submit_review'
      | 'issue'
      | 'invite_signatures'
      | 'send_reminder'
      | 'request_correction'
      | 'cancel',
    note?: string
  ) => {
    if (!selected) return;
    setBusyAction(action);
    try {
      const response = await fetch(`/api/agreements/${selected.id}/workflow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'The action could not be completed.');
      toast({
        title: 'Agreement updated',
        description:
          action === 'submit_review'
            ? 'The agreement was sent to the required reviewer.'
            : action === 'issue' || action === 'invite_signatures'
              ? 'Signature invitations are ready.'
              : 'The agreement workflow was updated.',
      });
      setSelected(null);
      setCorrectionOpen(false);
      setCorrectionNote('');
      router.refresh();
    } catch (error) {
      toast({
        title: 'Action failed',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setBusyAction('');
    }
  };

  const downloadAgreement = (agreement: DisplayAgreement) => {
    if (agreement.sourceUrl) {
      window.open(agreement.sourceUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    window.open(`/api/agreements/${agreement.id}/preview?format=html&download=1`, '_blank');
  };

  const clearFilters = () => setFilters(EMPTY_FILTERS);

  return (
    <div className="space-y-5">
      <AgentPageHeader
        title="Agreements"
        description="Create, approve, issue and track every contractual document across your property transactions."
        breadcrumb={[
          { label: 'Clients & deals', href: '/dashboard/agent/clients' },
          { label: 'Agreements', current: true },
        ]}
        actions={
          <PrimaryAction
            icon={<FilePlus2 className="h-4 w-4" />}
            onClick={() => router.push('/dashboard/agent/agreements/new')}
          >
            New agreement
          </PrimaryAction>
        }
      />

      <section
        aria-label="Agreement overview"
        className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900"
      >
        <div className="grid divide-y divide-zinc-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4 dark:divide-white/[0.08]">
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total agreements</p>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                {displayAgreements.length}
              </span>
              <span className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
                across {properties.length} properties
              </span>
            </div>
          </div>
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Needs action</p>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-2xl font-semibold tracking-tight text-amber-700 dark:text-amber-300">
                {needsAction}
              </span>
              <span className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
                drafts, corrections and reviews
              </span>
            </div>
          </div>
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Awaiting signature
            </p>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-2xl font-semibold tracking-tight text-sky-700 dark:text-sky-300">
                {awaitingSignature}
              </span>
              <span className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
                issued or partially signed
              </span>
            </div>
          </div>
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Fully executed</p>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-300">
                {executed}
              </span>
              <span className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
                {displayAgreements.length
                  ? `${Math.round((executed / displayAgreements.length) * 100)}% completion`
                  : 'No records yet'}
              </span>
            </div>
          </div>
        </div>
        {displayAgreements.length > 0 ? (
          <div className="border-t border-zinc-200 px-5 py-3 dark:border-white/[0.08]">
            <div className="flex h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              {AGREEMENT_TYPES.length > 0 &&
                (
                  [
                    ['executed', 'bg-emerald-500'],
                    ['awaiting_signature', 'bg-sky-500'],
                    ['partially_signed', 'bg-sky-400'],
                    ['approved', 'bg-teal-500'],
                    ['pending_review', 'bg-amber-500'],
                    ['pending_legal_review', 'bg-orange-500'],
                    ['pending_owner_approval', 'bg-amber-600'],
                    ['pending_company_approval', 'bg-orange-600'],
                    ['draft', 'bg-zinc-400'],
                    ['extraction_review', 'bg-violet-500'],
                    ['expired', 'bg-rose-400'],
                    ['cancelled', 'bg-rose-500'],
                    ['rejected', 'bg-rose-600'],
                  ] as Array<[AgreementWorkflowStatus, string]>
                ).map(([status, tone]) =>
                  statusCounts[status] > 0 ? (
                    <span
                      key={status}
                      className={tone}
                      style={{
                        width: `${(statusCounts[status] / displayAgreements.length) * 100}%`,
                      }}
                      title={`${AGREEMENT_STATUS_LABELS[status]}: ${statusCounts[status]}`}
                    />
                  ) : null
                )}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Review queue {statusCounts.pending_review + statusCounts.pending_legal_review + statusCounts.pending_owner_approval + statusCounts.pending_company_approval}</span>
              <span>Drafts {statusCounts.draft}</span>
              <span>Expiring records include expiration date filters below</span>
            </div>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-px border-t border-zinc-200 bg-zinc-200 sm:grid-cols-3 lg:grid-cols-6 dark:border-white/[0.08] dark:bg-white/[0.08]">
          {[
            ['Drafts', statusCounts.draft],
            ['Processing', statusCounts.uploading + statusCounts.processing_ocr + statusCounts.extraction_review],
            ['Pending review', statusCounts.pending_review + statusCounts.pending_legal_review],
            ['Pending approval', statusCounts.pending_owner_approval + statusCounts.pending_company_approval],
            ['Awaiting signatures', statusCounts.issued + statusCounts.awaiting_signature],
            ['Partially signed', statusCounts.partially_signed],
            ['Fully executed', statusCounts.executed],
            ['Expired', statusCounts.expired],
            ['Rejected', statusCounts.rejected],
            ['Cancelled', statusCounts.cancelled],
          ].map(([label, count]) => (
            <div key={String(label)} className="bg-white px-4 py-3 dark:bg-zinc-900">
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{label}</p>
              <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-white">{count}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-visible rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900">
        <div className="border-b border-zinc-200 p-4 dark:border-white/[0.08]">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search agreements</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-zinc-400" />
              <input
                type="search"
                value={filters.search}
                onChange={(event) => patchFilters('search', event.target.value)}
                placeholder="Search reference, title, property or party"
                className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-9 pr-9 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white dark:focus:bg-zinc-900"
              />
              {filters.search ? (
                <button
                  type="button"
                  onClick={() => patchFilters('search', '')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-700 dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by agreement category"
                value={filters.category}
                onChange={(event) =>
                  patchFilters('category', event.target.value as FilterState['category'])
                }
                className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] font-medium text-zinc-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
              >
                <option value="all">All categories</option>
                {AGREEMENT_CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.shortLabel}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by agreement status"
                value={filters.status}
                onChange={(event) =>
                  patchFilters('status', event.target.value as FilterState['status'])
                }
                className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] font-medium text-zinc-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
              >
                <option value="all">All statuses</option>
                {Object.entries(AGREEMENT_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label} ({statusCounts[value as AgreementWorkflowStatus]})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowFilters((open) => !open)}
                aria-expanded={showFilters}
                className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors ${
                  showFilters || activeFilterCount > 0
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeFilterCount > 0 ? (
                  <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          {showFilters ? (
            <div className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-white/[0.08]">
              <FilterSelect
                label="Agreement type"
                value={filters.type}
                onChange={(value) => patchFilters('type', value)}
                options={[
                  { value: 'all', label: 'All types' },
                  ...AGREEMENT_TYPES.map((type) => ({ value: type.id, label: type.label })),
                ]}
              />
              <FilterSelect
                label="Property"
                value={filters.property}
                onChange={(value) => patchFilters('property', value)}
                options={[
                  { value: 'all', label: 'All properties' },
                  ...properties.map((property) => ({
                    value: property.id,
                    label: property.label,
                  })),
                ]}
              />
              <FilterSelect
                label="Client or party"
                value={filters.client}
                onChange={(value) => patchFilters('client', value)}
                options={[
                  { value: 'all', label: 'All clients' },
                  ...clients.map((client) => ({ value: client.id, label: client.label })),
                ]}
              />
              <FilterSelect
                label="Transaction type"
                value={filters.transactionType}
                onChange={(value) => patchFilters('transactionType', value)}
                options={[
                  { value: 'all', label: 'All transactions' },
                  ...transactionTypes.map((transaction) => ({
                    value: transaction,
                    label: transaction.replace(/_/g, ' '),
                  })),
                ]}
              />
              <FilterSelect
                label="Signing status"
                value={filters.signing}
                onChange={(value) => patchFilters('signing', value as FilterState['signing'])}
                options={[
                  { value: 'all', label: 'All signing states' },
                  { value: 'outstanding', label: 'Outstanding signatures' },
                  { value: 'partial', label: 'Partially signed' },
                  { value: 'complete', label: 'Fully signed' },
                ]}
              />
              <FilterDate
                label="Created from"
                value={filters.createdFrom}
                onChange={(value) => patchFilters('createdFrom', value)}
              />
              <FilterDate
                label="Created to"
                value={filters.createdTo}
                onChange={(value) => patchFilters('createdTo', value)}
              />
              <FilterDate
                label="Expires from"
                value={filters.expiresFrom}
                onChange={(value) => patchFilters('expiresFrom', value)}
              />
              <FilterDate
                label="Expires to"
                value={filters.expiresTo}
                onChange={(value) => patchFilters('expiresTo', value)}
              />
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex h-10 items-center gap-2 px-2 text-[13px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  <RefreshCcw className="h-3.5 w-3.5" />
                  Reset all filters
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {filtered.length === 0 ? (
          <div className="px-5 py-12">
            <AgentEmptyState
              icon={<FolderOpen className="h-8 w-8" />}
              title={
                displayAgreements.length === 0
                  ? 'No agreements yet'
                  : 'No agreements match these filters'
              }
              description={
                displayAgreements.length === 0
                  ? 'Start from an approved template or upload an agreement prepared elsewhere.'
                  : 'Reset a filter or search a different party, property or reference.'
              }
              action={
                displayAgreements.length === 0 ? (
                  <PrimaryAction
                    onClick={() => router.push('/dashboard/agent/agreements/new')}
                    icon={<FilePlus2 className="h-4 w-4" />}
                  >
                    Create agreement
                  </PrimaryAction>
                ) : (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1320px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 dark:border-white/[0.08] dark:bg-zinc-800/40">
                    {[
                      'Agreement',
                      'Type',
                      'Property',
                      'Related parties',
                      'Deal',
                      'Created by',
                      'Created',
                      'Expires',
                      'Signing',
                      'Status',
                      '',
                    ].map((heading) => (
                      <th
                        key={heading || 'actions'}
                        scope="col"
                        className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400"
                      >
                        {heading || <span className="sr-only">Actions</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {filtered.map((agreement) => (
                    <tr
                      key={agreement.id}
                      className="group transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30"
                    >
                      <td className="max-w-[260px] px-4 py-3.5">
                        <Link
                          href={`/dashboard/agent/agreements/${agreement.id}`}
                          className="block truncate text-[13px] font-semibold text-zinc-950 hover:text-emerald-700 hover:underline dark:text-white dark:hover:text-emerald-300"
                        >
                          {agreement.title}
                        </Link>
                        <p className="mt-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {agreement.reference}
                        </p>
                      </td>
                      <td className="max-w-[170px] px-4 py-3.5">
                        <p className="truncate text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
                          {agreement.typeLabel}
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {findCategory(agreement.category)?.shortLabel}
                        </p>
                      </td>
                      <td className="max-w-[210px] px-4 py-3.5">
                        <p className="truncate text-[13px] text-zinc-800 dark:text-zinc-200">
                          {agreement.listing.title}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {agreement.listing.address}
                        </p>
                      </td>
                      <td className="max-w-[190px] px-4 py-3.5">
                        <p className="truncate text-[13px] text-zinc-800 dark:text-zinc-200">
                          {agreement.tenant?.fullName || 'Party not assigned'}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          Owner: {agreement.landlord?.fullName || 'Property owner'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[13px] capitalize text-zinc-800 dark:text-zinc-200">
                          {agreement.transactionType.replace(/_/g, ' ')}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                          {agreement.dealReference || 'Direct agreement'}
                        </p>
                      </td>
                      <td className="max-w-[150px] px-4 py-3.5">
                        <p className="truncate text-[12px] text-zinc-700 dark:text-zinc-300">
                          {agreement.agent?.fullName || 'Agent workspace'}
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                          Creator / facilitator
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-[12px] text-zinc-600 dark:text-zinc-300">
                        {readableDate(agreement.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-[12px] text-zinc-600 dark:text-zinc-300">
                        {readableDate(agreement.endDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <SigningProgress
                          signed={agreement.signatureCount}
                          total={agreement.expectedSignatures}
                          progress={agreement.signingProgress}
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusPill status={agreement.workflowStatus} />
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openAgreement(agreement)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 opacity-80 transition-colors hover:bg-zinc-100 hover:text-zinc-950 group-hover:opacity-100 dark:hover:bg-zinc-700 dark:hover:text-white"
                          aria-label={`Actions for ${agreement.title}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-zinc-200 lg:hidden dark:divide-white/[0.08]">
              {filtered.map((agreement) => (
                <article key={agreement.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/agent/agreements/${agreement.id}`}
                        className="block text-sm font-semibold text-zinc-950 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-300"
                      >
                        {agreement.title}
                      </Link>
                      <p className="mt-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {agreement.reference}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAgreement(agreement)}
                      className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      aria-label={`Actions for ${agreement.title}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StatusPill status={agreement.workflowStatus} />
                    <span className="rounded-full border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 dark:border-white/10 dark:text-zinc-300">
                      {agreement.typeLabel}
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Property</dt>
                      <dd className="mt-1 truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {agreement.listing.title}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Counterparty</dt>
                      <dd className="mt-1 truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {agreement.tenant?.fullName || 'Not assigned'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Created</dt>
                      <dd className="mt-1 font-medium text-zinc-800 dark:text-zinc-200">
                        {readableDate(agreement.createdAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500 dark:text-zinc-400">Expires</dt>
                      <dd className="mt-1 font-medium text-zinc-800 dark:text-zinc-200">
                        {readableDate(agreement.endDate)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex items-center gap-3">
                    <SigningProgress
                      signed={agreement.signatureCount}
                      total={agreement.expectedSignatures}
                      progress={agreement.signingProgress}
                    />
                    <Link
                      href={`/dashboard/agent/agreements/${agreement.id}`}
                      className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                    >
                      Open <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08] dark:text-zinc-400">
          <span>
            Showing {filtered.length} of {displayAgreements.length} agreements
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Statuses follow the configured approval and signature workflow.
          </span>
        </div>
      </section>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-xl p-0 dark:border-white/10 dark:bg-zinc-900">
          {selected ? (
            <>
              <DialogHeader className="mb-0 bg-zinc-50/80 dark:bg-zinc-800/30">
                <div className="flex items-start gap-3 pr-5">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-emerald-700 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-emerald-300 dark:ring-white/10">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <DialogTitle className="line-clamp-2">{selected.title}</DialogTitle>
                    <DialogDescription className="mt-1">
                      {selected.reference} · {selected.typeLabel}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={selected.workflowStatus} />
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {selected.listing.title} · {selected.signatureCount} of{' '}
                    {selected.expectedSignatures} signed
                  </span>
                </div>

                {correctionOpen ? (
                  <div className="mt-5">
                    <label
                      htmlFor="correction-note"
                      className="text-sm font-medium text-zinc-900 dark:text-white"
                    >
                      What needs correction?
                    </label>
                    <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                      This returns the agreement to extraction review. The original upload is
                      preserved.
                    </p>
                    <Textarea
                      id="correction-note"
                      value={correctionNote}
                      onChange={(event) => setCorrectionNote(event.target.value)}
                      placeholder="For example: confirm the commencement date and tenant address on page 2."
                      className="mt-3"
                      rows={4}
                    />
                  </div>
                ) : (
                  <div className="mt-5 grid gap-2">
                    <ActionRow
                      icon={<Eye className="h-4 w-4" />}
                      label="Open agreement workspace"
                      description="Review the document, parties, approvals and audit trail."
                      onClick={() => router.push(`/dashboard/agent/agreements/${selected.id}`)}
                    />
                    {['draft', 'extraction_review'].includes(selected.workflowStatus) ? (
                      <ActionRow
                        icon={<PenLine className="h-4 w-4" />}
                        label="Edit draft"
                        description="Update terms and extracted information before review."
                        onClick={() =>
                          router.push(`/dashboard/agent/agreements/new?edit=${selected.id}`)
                        }
                      />
                    ) : null}
                    <ActionRow
                      icon={<Download className="h-4 w-4" />}
                      label="Download document"
                      description={
                        selected.sourceName
                          ? selected.sourceName
                          : 'Download the platform-generated document.'
                      }
                      onClick={() => downloadAgreement(selected)}
                    />
                    {['draft', 'extraction_review'].includes(selected.workflowStatus) ? (
                      <ActionRow
                        icon={<Send className="h-4 w-4" />}
                        label="Submit for review"
                        description="Route to the owner, legal team or company as required."
                        onClick={() => void runWorkflow('submit_review')}
                        disabled={Boolean(busyAction)}
                      />
                    ) : null}
                    {selected.workflowStatus === 'approved' ? (
                      <ActionRow
                        icon={<FileCheck2 className="h-4 w-4" />}
                        label="Issue agreement"
                        description="Create signature invitations for the contractual parties."
                        onClick={() => void runWorkflow('issue')}
                        disabled={Boolean(busyAction)}
                      />
                    ) : null}
                    {['awaiting_signature', 'partially_signed'].includes(
                      selected.workflowStatus
                    ) ? (
                      <ActionRow
                        icon={<Clock3 className="h-4 w-4" />}
                        label="Track signatures"
                        description="Open signing progress, timestamps and participant status."
                        onClick={() =>
                          router.push(
                            `/dashboard/agent/agreements/${selected.id}?tab=signatures`
                          )
                        }
                      />
                    ) : null}
                    {['awaiting_signature', 'partially_signed'].includes(
                      selected.workflowStatus
                    ) ? (
                      <ActionRow
                        icon={<RefreshCcw className="h-4 w-4" />}
                        label="Send reminder"
                        description="Record and send a reminder to outstanding signatories."
                        onClick={() => void runWorkflow('send_reminder')}
                        disabled={Boolean(busyAction)}
                      />
                    ) : null}
                    {!['cancelled', 'expired', 'executed', 'superseded'].includes(
                      selected.workflowStatus
                    ) ? (
                      <ActionRow
                        icon={<Upload className="h-4 w-4" />}
                        label="Request correction"
                        description="Return the document for a tracked correction."
                        onClick={() => setCorrectionOpen(true)}
                      />
                    ) : null}
                    {['executed', 'expired'].includes(selected.workflowStatus) ? (
                      <ActionRow
                        icon={<ArrowRight className="h-4 w-4" />}
                        label="Renew agreement"
                        description="Create a new draft with the existing property and parties."
                        onClick={() =>
                          router.push(`/dashboard/agent/agreements/new?renewFrom=${selected.id}`)
                        }
                      />
                    ) : null}
                    {!['cancelled', 'expired', 'executed', 'superseded'].includes(
                      selected.workflowStatus
                    ) ? (
                      <ActionRow
                        icon={<Ban className="h-4 w-4" />}
                        label="Cancel agreement"
                        description="Cancel this workflow. The audit history remains available."
                        onClick={() => void runWorkflow('cancel', 'Cancelled by agent')}
                        destructive
                        disabled={Boolean(busyAction)}
                      />
                    ) : null}
                  </div>
                )}

                {busyAction ? (
                  <p className="mt-3 flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    <RefreshCcw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                    Updating agreement workflow…
                  </p>
                ) : null}
              </div>
              <DialogFooter className="mt-0">
                {correctionOpen ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCorrectionOpen(false)}
                    >
                      Back
                    </Button>
                    <Button
                      type="button"
                      onClick={() => void runWorkflow('request_correction', correctionNote)}
                      disabled={!correctionNote.trim() || Boolean(busyAction)}
                    >
                      Request correction
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                    Close
                  </Button>
                )}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-[13px] text-zinc-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FilterDate({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {label}
      </span>
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-[13px] text-zinc-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-200"
      />
    </label>
  );
}

function ActionRow({
  icon,
  label,
  description,
  onClick,
  destructive,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  description: string;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        destructive
          ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
          : 'text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/60'
      }`}
    >
      <span
        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
          destructive
            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">
          {description}
        </span>
      </span>
      <ChevronRight className="mt-1.5 h-4 w-4 shrink-0 text-zinc-400" />
    </button>
  );
}
