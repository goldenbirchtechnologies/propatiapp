import {
  AGREEMENT_STATUS_LABELS,
  AGREEMENT_STATUS_ORDER,
  findAgreementType,
  isRecord,
  stringFrom,
  type AgreementApprovalRoute,
  type AgreementWorkflowStatus,
} from './catalog';

export interface AgreementTimelineEvent {
  id: string;
  action: string;
  label: string;
  note?: string;
  actorId?: string;
  actorName?: string;
  at: string;
}

export interface AgreementSignatory {
  id?: string;
  name: string;
  email?: string;
  role: string;
  order: number;
  status: 'not_invited' | 'invited' | 'viewed' | 'signed' | 'declined';
  invitedAt?: string;
  signedAt?: string;
}

export interface AgreementWorkflowMeta {
  status: AgreementWorkflowStatus;
  approvalRoute: AgreementApprovalRoute;
  timeline: AgreementTimelineEvent[];
  signatories: AgreementSignatory[];
  signatureMode: 'sequential' | 'parallel';
  extraction?: {
    mode: 'text' | 'ocr' | 'manual' | 'fallback';
    fields: Record<string, string>;
    confidence: Record<string, number>;
    warnings: string[];
  };
  versions: Array<{
    version: number;
    label: string;
    createdAt: string;
    createdBy?: string;
  }>;
}

const LEGACY_STATUS_MAP: Record<string, AgreementWorkflowStatus> = {
  draft: 'draft',
  pending_landlord: 'awaiting_signature',
  pending_tenant: 'awaiting_signature',
  tenant_signed: 'partially_signed',
  landlord_signed: 'partially_signed',
  fully_signed: 'executed',
  active: 'executed',
  terminated: 'cancelled',
  expired: 'expired',
};

export function isWorkflowStatus(value: unknown): value is AgreementWorkflowStatus {
  return typeof value === 'string' && AGREEMENT_STATUS_ORDER.includes(value as AgreementWorkflowStatus);
}

export function getTemplateVars(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function getAgreementWorkflow(templateVars: unknown): AgreementWorkflowMeta {
  const vars = getTemplateVars(templateVars);
  const workflow = isRecord(vars.workflow) ? vars.workflow : {};
  const storedStatus = workflow.status;
  const fallbackStatus = LEGACY_STATUS_MAP[stringFrom(vars.databaseStatus)] ?? 'draft';
  const type = findAgreementType(stringFrom(vars.agreementTypeId));
  const rawExtraction = isRecord(workflow.extraction) ? workflow.extraction : {};

  return {
    status: isWorkflowStatus(storedStatus) ? storedStatus : fallbackStatus,
    approvalRoute:
      (['none', 'review', 'legal', 'owner', 'company'] as const).find(
        (route) => route === workflow.approvalRoute
      ) ?? type?.approvalRoute ?? 'review',
    timeline: Array.isArray(workflow.timeline)
      ? workflow.timeline.filter(isRecord).map((event, index) => ({
          id: stringFrom(event.id, `event-${index}`),
          action: stringFrom(event.action, 'updated'),
          label: stringFrom(event.label, 'Agreement updated'),
          note: stringFrom(event.note) || undefined,
          actorId: stringFrom(event.actorId) || undefined,
          actorName: stringFrom(event.actorName) || undefined,
          at: stringFrom(event.at, new Date().toISOString()),
        }))
      : [],
    signatories: Array.isArray(workflow.signatories)
      ? workflow.signatories.filter(isRecord).map((signer, index) => ({
          id: stringFrom(signer.id) || undefined,
          name: stringFrom(signer.name),
          email: stringFrom(signer.email) || undefined,
          role: stringFrom(signer.role, 'Signatory'),
          order: Number(signer.order) || index + 1,
          status: (['not_invited', 'invited', 'viewed', 'signed', 'declined'] as const).find(
            (status) => status === signer.status
          ) ?? 'not_invited',
          invitedAt: stringFrom(signer.invitedAt) || undefined,
          signedAt: stringFrom(signer.signedAt) || undefined,
        }))
      : [],
    signatureMode: workflow.signatureMode === 'sequential' ? 'sequential' : 'parallel',
    extraction: isRecord(workflow.extraction)
      ? {
          mode:
            (['text', 'ocr', 'manual', 'fallback'] as const).find(
              (mode) => mode === rawExtraction.mode
            ) ?? 'manual',
          fields: isRecord(rawExtraction.fields)
            ? Object.fromEntries(
                Object.entries(rawExtraction.fields).map(([key, value]) => [
                  key,
                  stringFrom(value),
                ])
              )
            : {},
          confidence: isRecord(rawExtraction.confidence)
            ? Object.fromEntries(
                Object.entries(rawExtraction.confidence).map(([key, value]) => [
                  key,
                  typeof value === 'number' ? value : Number(value) || 0,
                ])
              )
            : {},
          warnings: Array.isArray(rawExtraction.warnings)
            ? rawExtraction.warnings.filter(
                (warning): warning is string => typeof warning === 'string'
              )
            : [],
        }
      : undefined,
    versions: Array.isArray(workflow.versions)
      ? workflow.versions.filter(isRecord).map((version, index) => ({
          version: Number(version.version) || index + 1,
          label: stringFrom(version.label, `Version ${index + 1}`),
          createdAt: stringFrom(version.createdAt, new Date().toISOString()),
          createdBy: stringFrom(version.createdBy) || undefined,
        }))
      : [],
  };
}

export function resolveWorkflowStatus(input: {
  status: string;
  templateVars?: unknown;
  signatures?: Array<{ role?: string | null; signedAt?: Date | string | null }>;
}): AgreementWorkflowStatus {
  const workflow = getAgreementWorkflow(input.templateVars);
  const workflowStored = isRecord(getTemplateVars(input.templateVars).workflow)
    ? getTemplateVars(input.templateVars).workflow
    : {};
  if (isWorkflowStatus((workflowStored as Record<string, unknown>).status)) return workflow.status;

  const signatureCount = input.signatures?.filter((signature) => signature.signedAt).length ?? 0;
  if (signatureCount > 0 && input.status === 'draft') return 'partially_signed';
  return LEGACY_STATUS_MAP[input.status] ?? workflow.status ?? 'draft';
}

export function workflowLabel(status: AgreementWorkflowStatus) {
  return AGREEMENT_STATUS_LABELS[status] ?? status;
}

export function statusTone(status: AgreementWorkflowStatus) {
  if (status === 'executed' || status === 'approved') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200';
  }
  if (
    status === 'pending_review' ||
    status === 'pending_legal_review' ||
    status === 'pending_owner_approval' ||
    status === 'pending_company_approval' ||
    status === 'extraction_review'
  ) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200';
  }
  if (
    status === 'rejected' ||
    status === 'cancelled' ||
    status === 'expired'
  ) {
    return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200';
  }
  if (
    status === 'awaiting_signature' ||
    status === 'partially_signed' ||
    status === 'issued'
  ) {
    return 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200';
  }
  if (status === 'processing_ocr' || status === 'uploading') {
    return 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-200';
  }
  return 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200';
}

export function statusNeedsAction(status: AgreementWorkflowStatus) {
  return [
    'draft',
    'extraction_review',
    'pending_review',
    'pending_legal_review',
    'pending_owner_approval',
    'pending_company_approval',
    'partially_signed',
  ].includes(status);
}

export function statusNeedsSignature(status: AgreementWorkflowStatus) {
  return ['issued', 'awaiting_signature', 'partially_signed'].includes(status);
}

export function approvalStatusForRoute(route: AgreementApprovalRoute): AgreementWorkflowStatus {
  switch (route) {
    case 'legal':
      return 'pending_legal_review';
    case 'owner':
      return 'pending_owner_approval';
    case 'company':
      return 'pending_company_approval';
    case 'review':
      return 'pending_review';
    default:
      return 'approved';
  }
}

export function createTimelineEvent(input: {
  action: string;
  label: string;
  note?: string;
  actorId?: string | null;
  actorName?: string | null;
}): AgreementTimelineEvent {
  const at = new Date().toISOString();
  return {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    action: input.action,
    label: input.label,
    note: input.note,
    actorId: input.actorId ?? undefined,
    actorName: input.actorName ?? undefined,
    at,
  };
}

export function defaultSignatories(input: {
  owner: { id: string; fullName: string | null; email: string };
  client: { id: string; fullName: string | null; email: string };
  roles: string[];
}): AgreementSignatory[] {
  const base = [
    {
      id: input.owner.id,
      name: input.owner.fullName || input.owner.email,
      email: input.owner.email,
      role: input.roles[0] ?? 'Property owner',
      order: 1,
      status: 'not_invited' as const,
    },
    {
      id: input.client.id,
      name: input.client.fullName || input.client.email,
      email: input.client.email,
      role: input.roles[1] ?? 'Counterparty',
      order: 2,
      status: 'not_invited' as const,
    },
  ];
  const extras = input.roles.slice(2).map((role, index) => ({
    name: '',
    role,
    order: index + 3,
    status: 'not_invited' as const,
  }));
  return [...base, ...extras];
}
