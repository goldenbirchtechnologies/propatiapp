'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock3, FileText, PenLine, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDateLong } from '@/lib/utils';

type Agreement = {
  id: string;
  type: string;
  status: string;
  rentAmount: number;
  rentPeriod: string | null;
  startDate: string | null;
  endDate: string | null;
  pdfUrl: string | null;
  landlord: { fullName: string | null; email: string | null } | null;
  tenant: { fullName: string | null; email: string | null } | null;
  signatures: { id: string; role: string; signedAt: string }[];
  listing: { title: string; address: string; area: string | null; state: string | null } | null;
};

type Props = { agreement: Agreement };

function agreementRef(id: string) {
  return `AGR-${id.slice(-8).toUpperCase()}`;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    draft: 'Draft',
    pending_landlord: 'Awaiting landlord signature',
    pending_tenant: 'Awaiting tenant signature',
    tenant_signed: 'Tenant signature recorded',
    landlord_signed: 'Landlord signature recorded',
    fully_signed: 'Signatures recorded',
    terminated: 'Terminated',
    expired: 'Expired',
  };
  return labels[status] ?? status.replace(/_/g, ' ');
}

export default function TenantAgreementSignClient({ agreement }: Props) {
  const copyText = useTranslations();

  const hasTenantSigned = agreement.signatures.some((signature) => signature.role === 'tenant');
  const hasLandlordSigned = agreement.signatures.some((signature) => signature.role === 'landlord');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href={`/dashboard/tenant/agreements/${agreement.id}`}
        className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to agreement
      </Link>

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-zinc-900/60">
        <div className="border-b border-zinc-200 bg-[var(--tint)] p-5 dark:border-white/[0.08] sm:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-500">
                <PenLine className="h-4 w-4" /> Tenant signing
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                {copyText('sections.signingDetails')}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Electronic signing is unavailable. Review the signature records below and contact your landlord or agent for next steps.
              </p>
            </div>
            <Badge variant="outline" className="font-mono">{agreementRef(agreement.id)}</Badge>
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{copyText('common.agreement')}</p>
              <h2 className="mt-1 text-lg font-semibold text-zinc-950 dark:text-white">
                {agreement.listing?.title ?? 'Tenancy agreement'}
              </h2>
              {agreement.listing?.address && (
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  {[agreement.listing.address, agreement.listing.area, agreement.listing.state].filter(Boolean).join(', ')}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 p-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                  <UserRound className="h-4 w-4" /> {copyText('navigation.landlord')}
                </div>
                <p className="mt-2 font-medium text-zinc-900 dark:text-white">{agreement.landlord?.fullName ?? copyText('common.notListed')}</p>
                {agreement.landlord?.email && <p className="mt-1 break-all text-xs text-zinc-500">{agreement.landlord.email}</p>}
                <div className="mt-3 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  {hasLandlordSigned ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Clock3 className="h-4 w-4" />}
                  {hasLandlordSigned ? 'Signature record present' : 'No signature record'}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200 p-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                  <UserRound className="h-4 w-4" /> {copyText('navigation.tenant')}
                </div>
                <p className="mt-2 font-medium text-zinc-900 dark:text-white">{agreement.tenant?.fullName ?? copyText('workflow.you')}</p>
                {agreement.tenant?.email && <p className="mt-1 break-all text-xs text-zinc-500">{agreement.tenant.email}</p>}
                <div className="mt-3 flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  {hasTenantSigned ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Clock3 className="h-4 w-4" />}
                  {hasTenantSigned ? 'Signature record present' : 'No signature record'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
              These records show the signing status in PropatiBox. They do not verify a signing provider or determine legal effect.
            </div>
          </div>

          <aside className="h-fit rounded-xl bg-zinc-50 p-5 dark:bg-white/[0.04]">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Record summary</p>
            <div className="mt-4 space-y-4 text-sm">
              <div>
                <p className="text-xs text-zinc-500">{copyText('operations.signingStatus')}</p>
                <p className="mt-1 font-medium text-zinc-900 dark:text-white">{statusLabel(agreement.status)}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">{copyText('operations.rentAmount')}</p>
                <p className="mt-1 font-medium text-zinc-900 dark:text-white">{formatCurrency(agreement.rentAmount)}{agreement.rentPeriod ? ` / ${agreement.rentPeriod}` : ''}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Tenancy dates</p>
                <p className="mt-1 font-medium text-zinc-900 dark:text-white">
                  {agreement.startDate ? formatDateLong(agreement.startDate) : 'Start date not set'}
                </p>
                <p className="text-xs text-zinc-500">
                  {agreement.endDate ? `Ends ${formatDateLong(agreement.endDate)}` : 'End date not set'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-2">
              <Button asChild>
                <Link href={`/dashboard/tenant/agreements/${agreement.id}`}>View agreement record</Link>
              </Button>
              {agreement.pdfUrl && (
                <Button asChild variant="outline">
                  <a href={agreement.pdfUrl} target="_blank" rel="noreferrer">
                    <FileText className="mr-2 h-4 w-4" /> Open agreement PDF
                  </a>
                </Button>
              )}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
