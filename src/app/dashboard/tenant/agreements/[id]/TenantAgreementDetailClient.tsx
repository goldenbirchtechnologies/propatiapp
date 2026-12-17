'use client';

import { StampDutyWidget } from '@/components/agreements/stamp-duty-widget';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { FileText, Home, User, ShieldCheck, Scale, Download, Printer, Gavel, Building2, Fingerprint, Lock, Receipt, Folder, CheckCircle2, Clock, Pen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatNairaFull, formatDateLong, formatCurrency } from '@/lib/utils';

type Agreement = {
  id: string;
  createdAt: string;
  type: string;
  status: string;
  rentAmount: number;
  cautionDeposit: number;
  serviceCharge: number;
  rentPeriod: string | null;
  startDate: string | null;
  endDate: string | null;
  specialClauses: string | null;
  jurisdictionState: string | null;
  governingStatute: string | null;
  landlordSignedAt: string | null;
  tenantSignedAt: string | null;
  pdfUrl: string | null;
  pdfContentHash: string | null;
  lockStatus: string;
  integrityChainHash: string | null;
  listing: {
    id: string;
    title: string;
    address: string;
    area: string | null;
    state: string | null;
    description: string;
    price: number;
    images: { url: string; isCover: boolean }[];
  } | null;
  landlord: { id: string; fullName: string | null; email: string | null; phone: string | null; avatarUrl: string | null } | null;
  tenant: { id: string; fullName: string | null; email: string | null; phone: string | null; avatarUrl: string | null } | null;
  agent: { id: string; fullName: string | null; email: string | null; phone: string | null; avatarUrl: string | null } | null;
  parties: {name:string;role:string;id?:string}[];
  signatures: { id: string; signerId:string; role: string; signedAt: string; consentText: string | null; checksum: string | null }[];
  transactions: { id: string; type: string; amount: number; status: string; createdAt: string }[];
  tenancyDeposit: {
    id: string;
    amount: number;
    refundAmount: number;
    refundedAmount: number;
    deductionAmount: number;
    status: string;
    refundReason: string | null;
    refundRequestedAt: string | null;
    refundInitiatedAt: string | null;
    refundedAt: string | null;
  } | null;
  rentSchedule: { id: string; dueDate: string; amount: number; status: string }[];
  stampDuty: { amount: number; status: string; certificateNumber: string | null; remitaRrr: string | null } | null;
};

function deedRef(id: string) { return `AGR-${id.slice(-8).toUpperCase()}`; }
function initials(name: string | null | undefined) { return (name ?? '—').split(' ').filter(Boolean).slice(0,2).map(s=>s[0]?.toUpperCase()).join('') || '—'; }

const STATUS_LABEL: Record<string,string> = { draft:'Draft', pending_landlord:'Awaiting landlord signature', pending_tenant:'Awaiting your signature', tenant_signed:'Tenant signed', landlord_signed:'Landlord signed', fully_signed:'Fully signed', terminated:'Terminated', expired:'Expired' };

export default function TenantAgreementDetailClient({ agreement }: { agreement: Agreement }) {
  const copyText = useTranslations();
  const [tenancyDeposit, setTenancyDeposit] = useState(agreement.tenancyDeposit);
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  const cover = agreement.listing?.images.find(i=>i.isCover) ?? agreement.listing?.images[0];
  const hasTenantSigned = agreement.signatures.some(s=>s.role==='tenant');
  const isSignable = ['pending_tenant','landlord_signed','pending_landlord'].includes(agreement.status) && !hasTenantSigned;
  const label = STATUS_LABEL[agreement.status] ?? agreement.status;

  async function requestCautionRefund() {
    if (!tenancyDeposit) return;
    setRefundSubmitting(true);
    setRefundError(null);
    try {
      const response = await fetch(`/api/tenancy-deposits/${tenancyDeposit.id}/request-refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const payload = (await response.json().catch(() => null)) as { data?: typeof tenancyDeposit; error?: string } | null;
      if (!response.ok || !payload?.data) throw new Error(payload?.error || 'Could not request the caution refund.');
      setTenancyDeposit({ ...tenancyDeposit, ...payload.data });
    } catch (error) {
      setRefundError(error instanceof Error ? error.message : 'Could not request the caution refund.');
    } finally {
      setRefundSubmitting(false);
    }
  }

  const parties = agreement.parties.length ? agreement.parties : [
    {role:'Landlord',name:agreement.landlord?.fullName||'Landlord',id:undefined},
    {role:'Tenant',name:agreement.tenant?.fullName||'Tenant',id:undefined},
  ];
  const stepper=parties.map((party,i)=>{
    const sig=agreement.signatures.find(s=>party.id?s.signerId===party.id:s.role===(i===0?'landlord':'tenant'));
    return {title:party.role,sub:party.name,done:!!sig,meta:sig?'Signature recorded':'Waiting',sig};
  });

  return (
    <div className="space-y-6">
      {/* Title banner */}
      <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">{agreement.listing?.title ?? 'Tenancy agreement'}</h1>
              <StatusBadge status={agreement.status}>{label}</StatusBadge>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              <Home className="h-4 w-4 text-primary" /> {agreement.listing?.address ?? '—'}{agreement.listing?.state ? `, ${agreement.listing.state}` : ''} • <span className="font-mono font-medium text-zinc-900 dark:text-white">{copyText('workspace.referenceCaption')} {deedRef(agreement.id)}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {agreement.pdfUrl ? (
              <Button asChild variant="outline" size="sm"><a href={agreement.pdfUrl} target="_blank" rel="noopener noreferrer"><Download className="mr-1 h-4 w-4" /> Open agreement PDF</a></Button>
            ) : <Button variant="outline" size="sm" disabled><Download className="mr-1 h-4 w-4" /> PDF not available</Button>}
            <Button variant="outline" size="sm" onClick={()=>window.print()}><Printer className="mr-1 h-4 w-4" /> Print details</Button>
            {agreement.status!=='draft' ? <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90"><Link href={`/dashboard/tenant/agreements/${agreement.id}/sign`}><Pen className="mr-1 h-4 w-4" /> {isSignable?'Review and sign':'View PDF and signatures'}</Link></Button> : null}
          </div>
        </div>

        {/* Stepper */}
        <div className="mt-5 rounded-xl bg-zinc-50 dark:bg-white/[0.04] p-4">
          <div className="mb-3 flex items-center justify-between text-[11px] font-semibold text-zinc-500">
            <span>Signature status</span>
            <span className="font-mono text-primary dark:text-[#4edea3]">{stepper.filter(s=>s.done).length}/{stepper.length} signature records</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {stepper.map((s,i)=> (
              <div key={i} className="flex gap-3 rounded-lg bg-white dark:bg-zinc-900 p-3 shadow-sm">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.done ? 'bg-primary text-white' : 'bg-zinc-200 dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-400'}`}>{s.done ? '✓' : i+1}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">{s.title}</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">{s.sub}</p>
                  <p className={`text-xs font-medium ${s.done ? 'text-primary dark:text-[#4edea3]' : 'text-zinc-500'}`}>{s.meta}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {agreement.status==='fully_signed' && <StampDutyWidget agreementId={agreement.id}/>}
      {tenancyDeposit ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 dark:bg-primary/10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><ShieldCheck className="h-5 w-5 text-primary" /> Caution deposit protection</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{formatNairaFull(tenancyDeposit.amount)} is held separately from the landlord wallet and can only leave escrow through the deposit workflow.</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-primary">Status: {tenancyDeposit.status.replaceAll('_', ' ')}</p>
            </div>
            {['terminated', 'expired'].includes(agreement.status) && ['held', 'refund_failed'].includes(tenancyDeposit.status) ? (
              <Button type="button" onClick={requestCautionRefund} disabled={refundSubmitting} className="shrink-0 bg-primary text-white hover:bg-primary/90">
                {refundSubmitting ? 'Requesting…' : 'Request caution refund'}
              </Button>
            ) : null}
          </div>
          {refundError ? <p className="mt-3 text-xs text-red-500">{refundError}</p> : null}
          {tenancyDeposit.status === 'refund_pending' ? <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-300">The landlord or PropatiBox admin approved the refund. Paystack is processing it; the status will update from the provider webhook.</p> : null}
          {tenancyDeposit.status === 'refunded' ? <p className="mt-3 text-xs text-primary">The caution deposit refund has been processed through Paystack.</p> : null}
        </div>
      ) : null}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList aria-label="Agreement sections">
          <TabsTrigger value="overview"><FileText className="mr-1 h-4 w-4" /> {copyText('navigation.overview')}</TabsTrigger>
          <TabsTrigger value="terms"><Scale className="mr-1 h-4 w-4" /> {copyText('authentication.terms')}</TabsTrigger>
          <TabsTrigger value="signatures"><Fingerprint className="mr-1 h-4 w-4" /> {copyText('workflow.signatures')}</TabsTrigger>
          <TabsTrigger value="ledger"><Receipt className="mr-1 h-4 w-4" /> {copyText('navigation.payments')}</TabsTrigger>
          <TabsTrigger value="documents"><Folder className="mr-1 h-4 w-4" /> {copyText('navigation.documents')}</TabsTrigger>
          <TabsTrigger value="activity"><Clock className="mr-1 h-4 w-4" /> {copyText('workspace.activity')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="space-y-6 lg:col-span-8">
              {/* Hero gallery */}
              <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50">
                <div className="relative h-80 bg-zinc-100 dark:bg-zinc-900">
                  {cover ? <img src={cover.url} alt={agreement.listing?.title ?? ''} className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-zinc-400"><Building2 className="h-10 w-10" /></div>}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  {/* Only facts drawn from the listing; the previous banner pinned a
                      fixed "Ikoyi Waterfront Corridor / Diplomatic Embassy Grade"
                      to every agreement regardless of the property. */}
                  {agreement.listing?.area || agreement.listing?.state ? (
                    <div className="absolute left-4 top-4 flex gap-2 text-[11px] font-semibold">
                      <span className="rounded bg-white/90 px-2.5 py-1 text-zinc-900">
                        {[agreement.listing?.area, agreement.listing?.state].filter(Boolean).join(' · ').toUpperCase()}
                      </span>
                    </div>
                  ) : null}
                  <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
                    <div className="min-w-0">
                      <p className="text-xs text-white/80">PREMISES IDENTIFICATION</p>
                      <h2 className="truncate text-lg font-bold">{agreement.listing?.title ?? '—'}</h2>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 p-2">
                  {(agreement.listing?.images.slice(0,4) ?? []).map((img,idx)=> (
                    <div key={idx} className={`relative h-20 overflow-hidden rounded-lg ${idx===0 ? 'ring-2 ring-primary' : ''}`}>
                      <img src={img.url} alt="" className="h-full w-full object-cover" />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 bg-zinc-50 dark:bg-white/[0.04] p-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded bg-white dark:bg-zinc-900 px-3 py-1.5"><Home className="h-4 w-4 text-primary" /> {formatCurrency(agreement.rentAmount)}{agreement.rentPeriod ? ` / ${agreement.rentPeriod}` : ''}</span>
                  <span className="inline-flex items-center gap-1.5 rounded bg-white dark:bg-zinc-900 px-3 py-1.5"><ShieldCheck className="h-4 w-4 text-primary" /> {formatCurrency(agreement.cautionDeposit)} caution</span>
                  <span className="inline-flex items-center gap-1.5 rounded bg-white dark:bg-zinc-900 px-3 py-1.5"><Receipt className="h-4 w-4 text-primary" /> {formatCurrency(agreement.serviceCharge)} service charge</span>
                </div>
              </div>

              {/* Terms matrix */}
              <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white"><Building2 className="h-5 w-5 text-primary" /> Tenancy terms and amounts</h3>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4">
                    <p className="text-[11px] font-semibold text-zinc-500">TENANCY NATURE</p>
                    <p className="mt-1 font-semibold capitalize text-zinc-900 dark:text-white">{agreement.type.replace(/_/g,' ')}</p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">Agreement type on record</p>
                  </div>
                  <div className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4">
                    <p className="text-[11px] font-semibold text-zinc-500">COMMENCEMENT</p>
                    <p className="mt-1 font-semibold text-zinc-900 dark:text-white">{agreement.startDate ? formatDateLong(agreement.startDate) : '—'}</p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">Tenancy start date</p>
                  </div>
                  <div className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4">
                    <p className="text-[11px] font-semibold text-zinc-500">EXPIRATION (TERM END)</p>
                    <p className="mt-1 font-semibold text-zinc-900 dark:text-white">{agreement.endDate ? formatDateLong(agreement.endDate) : '—'}</p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">Tenancy end date</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 rounded-xl bg-zinc-50 dark:bg-white/[0.03] p-3 md:grid-cols-2">
                  <div className="rounded-lg bg-white dark:bg-zinc-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500"><span>{copyText('operations.rentAmount')}</span><span className="rounded bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300">{agreement.rentPeriod ?? 'Period not set'}</span></div>
                    <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">{formatNairaFull(agreement.rentAmount)}</p>
                    <p className="mt-2 flex justify-between border-t border-zinc-100 dark:border-white/[0.06] pt-2 font-mono text-xs text-zinc-600 dark:text-zinc-400"><span>Period:</span><span className="font-semibold text-zinc-900 dark:text-white">{agreement.rentPeriod ?? '—'}</span></p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-zinc-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500"><span>{copyText('common.cautionDeposit')}</span><span className="rounded bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300">Amount on record</span></div>
                    <p className="mt-1 font-mono text-2xl font-bold text-primary dark:text-[#4edea3]">{formatNairaFull(agreement.cautionDeposit)}</p>
                    <p className="mt-2 border-t border-zinc-100 pt-2 text-xs text-zinc-600 dark:border-white/[0.06] dark:text-zinc-400">This value is recorded on the agreement.</p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-zinc-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500"><span>{copyText('common.serviceCharge')}</span><span className="rounded bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300">Amount on record</span></div>
                    <p className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-white">{formatNairaFull(agreement.serviceCharge)}</p>
                    <p className="mt-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">Billing period not specified</p>
                  </div>
                </div>
              </div>

              {/* Description */}
              {agreement.listing?.description && (
                <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-5">
                  <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Home className="h-5 w-5 text-primary" /> Property description</h3>
                  <p className="mt-3 whitespace-pre-wrap leading-relaxed text-sm text-zinc-700 dark:text-zinc-300">{agreement.listing.description}</p>
                </div>
              )}

              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900/50">
                <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Gavel className="h-5 w-5 text-primary" /> {copyText('workflow.clauses')}</h3>
                {agreement.specialClauses ? (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-zinc-700 dark:text-zinc-300">{agreement.specialClauses}</p>
                ) : (
                  <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">No special clauses are recorded here. Review the agreement document for its full terms.</p>
                )}
              </div>
            </div>

            {/* Right sidebar */}
            <div className="space-y-6 lg:col-span-4">
              <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-5">
                <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><User className="h-5 w-5 text-primary" /> {copyText('operations.parties')} <span className="ml-auto font-mono text-xs text-zinc-500">{[agreement.landlord, agreement.tenant, agreement.agent].filter(Boolean).length} listed</span></h3>
                <div className="mt-4 space-y-3">
                  {[
                    { label:'Landlord', name: agreement.landlord?.fullName, sub: agreement.landlord?.email, meta: 'Party on this record', avatar: agreement.landlord?.avatarUrl, initials: initials(agreement.landlord?.fullName) },
                    { label:'Tenant', name: agreement.tenant?.fullName, sub: agreement.tenant?.email, meta: 'Party on this record', avatar: agreement.tenant?.avatarUrl, initials: initials(agreement.tenant?.fullName) },
                    ...(agreement.agent ? [{ label:'Agent', name: agreement.agent.fullName, sub: agreement.agent.email, meta: 'Linked to this record', avatar: agreement.agent.avatarUrl, initials: initials(agreement.agent.fullName) }] : []),
                  ].map((p)=> (
                    <div key={p.label} className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4">
                      <p className="text-[11px] font-semibold text-zinc-500">{p.label}</p>
                      <div className="mt-1 flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 font-bold text-[var(--sovereign-hover)] dark:text-[#6ffbbe]">
                          {p.avatar ? <img src={p.avatar} alt={p.name ?? ''} className="h-full w-full object-cover" /> : p.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{p.name ?? '—'}</p>
                          <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">{p.sub ?? '—'}</p>
                          <p className="font-mono text-[11px] text-zinc-500">{p.meta}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-5">
                <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><ShieldCheck className="h-5 w-5 text-primary" /> Linked records</h3>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-white/[0.04]"><FileText className="h-5 w-5 shrink-0 text-zinc-500" /><div><p className="font-semibold text-zinc-900 dark:text-white">Agreement record</p><p className="text-xs text-zinc-600 dark:text-zinc-400">Signing status and tenancy dates are shown separately.</p></div></div>

                  <div className="flex gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-white/[0.04]"><Receipt className="h-5 w-5 shrink-0 text-zinc-500" /><div><p className="font-semibold text-zinc-900 dark:text-white">{copyText('navigation.paymentRecords')}</p><p className="text-xs text-zinc-600 dark:text-zinc-400">{agreement.transactions.length} transaction records linked to this agreement.</p></div></div>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Folder className="h-5 w-5 text-primary" /> Agreement documents</h3>
                </div>
                <div className="mt-4 space-y-2">
                  {agreement.pdfUrl ? (
                    <a href={agreement.pdfUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg bg-zinc-50 p-3 hover:bg-zinc-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.06]">
                      <span className="flex items-center gap-3"><FileText className="h-6 w-6 text-red-500" /><span><p className="text-sm font-semibold leading-tight text-zinc-900 dark:text-white">Agreement PDF</p><p className="font-mono text-[11px] text-zinc-500">File linked to this record</p></span></span>
                      <Download className="h-5 w-5 text-zinc-500" />
                    </a>
                  ) : <div className="flex items-center gap-3 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600 dark:bg-white/[0.04] dark:text-zinc-400"><FileText className="h-6 w-6" /> No PDF is linked to this agreement.</div>}
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="terms" className="mt-6">
          <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Scale className="h-5 w-5 text-primary" /> Additional agreement fields</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-3 text-sm">
              <div className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4"><p className="text-xs text-zinc-500">JURISDICTION STATE</p><p className="mt-1 font-semibold text-zinc-900 dark:text-white">{agreement.jurisdictionState ?? copyText('common.notSpecified')}</p></div>
              <div className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4"><p className="text-xs text-zinc-500">GOVERNING STATUTE</p><p className="mt-1 font-semibold text-zinc-900 dark:text-white">{agreement.governingStatute ?? copyText('common.notSpecified')}</p></div>
              <div className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4"><p className="text-xs text-zinc-500">RECORD LOCK STATUS</p><p className="mt-1 font-mono text-xs font-semibold text-zinc-900 dark:text-white">{agreement.lockStatus}</p><p className="truncate font-mono text-[11px] text-zinc-500">Stored identifier: {agreement.integrityChainHash ?? '—'}</p></div>
            </div>
            {agreement.specialClauses ? <div className="mt-6 rounded-lg border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 p-4"><p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{copyText('workflow.clauses')}</p><p className="mt-2 whitespace-pre-wrap text-sm text-zinc-900 dark:text-white">{agreement.specialClauses}</p></div> : <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">No special clauses recorded for this deed.</p>}
            <div className="mt-6 rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4 font-mono text-xs text-zinc-600 dark:text-zinc-400">
              <p className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white"><Lock className="h-4 w-4" /> Identifiers stored on this agreement record</p>
              <p className="mt-1 truncate">pdfContentHash: {agreement.pdfContentHash ?? '—'}</p>
              <p className="truncate">chainHash: {agreement.integrityChainHash ?? '—'}</p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="signatures" className="mt-6">
          <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Fingerprint className="h-5 w-5 text-primary" /> Signature records</h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">Recorded signatures do not identify a third-party provider or determine legal effect.</p>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {stepper.map(({title:role,sub,sig},index)=>{
                return (
                  <div key={index} className="rounded-lg bg-zinc-50 dark:bg-white/[0.04] p-4">
                    <div className="flex items-center justify-between text-xs text-zinc-500"><span className="">{role}</span>{sig ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Clock className="h-4 w-4" />}</div>
                    <p className="mt-1 font-semibold text-zinc-900 dark:text-white">{sub}</p>

                    <div className="mt-3 rounded bg-white dark:bg-zinc-900 p-3 text-center">
                      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{sig ? 'Signature record present' : copyText('operations.awaitingSignature')}</p>
                    <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">{sig ? `Stored checksum: ${sig.checksum?.slice(0,32) ?? '—'}` : 'No signature record'}</p>
                    </div>
                    <p className="mt-2 font-mono text-xs font-medium text-primary dark:text-[#4edea3]">{sig ? `Signed: ${formatDateLong(sig.signedAt)}` : 'Not yet signed'}</p>
                  </div>
                );
              })}
            </div>
            {isSignable && (
              <div className="mt-6 flex flex-wrap gap-3">
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"><Link href={'/dashboard/tenant/agreements/'+agreement.id+'/sign'}>Review the PDF and sign with your name, a drawing or an image.</Link></p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="ledger" className="mt-6">
          <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Receipt className="h-5 w-5 text-primary" /> Payments and rent schedule</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-white/[0.04] text-[11px] text-zinc-500">
                    <th className="px-3 py-2">Transaction Ref &amp; Item</th>
                    <th className="px-3 py-2">Recorded date</th>
                    <th className="px-3 py-2">{copyText('common.status')}</th>
                    <th className="px-3 py-2 text-right">{copyText('common.amountNgn')}</th>
                    <th className="px-3 py-2 text-right">{copyText('common.action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                  {agreement.transactions.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-10 text-center text-sm text-zinc-600 dark:text-zinc-400">No payment transactions are linked to this agreement.</td></tr>
                  ) : agreement.transactions.map((tx)=> (
                    <tr key={tx.id} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.03]">
                      <td className="px-3 py-3"><p className="font-semibold capitalize text-zinc-900 dark:text-white">{tx.type.replace(/_/g,' ')}</p><p className="font-mono text-[11px] text-zinc-500">{tx.id.slice(0,12).toUpperCase()}</p></td>
                      <td className="px-3 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">{formatDateLong(tx.createdAt)}</td>
                      <td className="px-3 py-3"><StatusBadge status={tx.status}>{tx.status.replaceAll('_', ' ')}</StatusBadge></td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-zinc-900 dark:text-white">{formatNairaFull(tx.amount)}</td>
                      <td className="px-3 py-3 text-right text-xs text-zinc-500">—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {agreement.rentSchedule.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">Rent Schedule</h4>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {agreement.rentSchedule.map((r)=> (
                    <div key={r.id} className="flex items-center justify-between rounded-lg bg-zinc-50 dark:bg-white/[0.04] px-3 py-2.5 text-sm">
                      <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400">{r.dueDate}</span>
                      <span className="font-mono font-semibold text-zinc-900 dark:text-white">{formatNairaFull(r.amount)}</span>
                      <StatusBadge status={r.status} className="text-[11px]">{r.status.replaceAll('_', ' ')}</StatusBadge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="documents" className="mt-6">
          <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-900/50 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Folder className="h-5 w-5 text-primary" /> Agreement documents</h3>
            <div className="mt-4 space-y-2">
              {agreement.pdfUrl ? (
                <a href={agreement.pdfUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg bg-zinc-50 p-4 hover:bg-zinc-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.06]">
                  <span className="flex items-center gap-3"><FileText className="h-6 w-6 text-red-500" /><span><p className="text-sm font-semibold text-zinc-900 dark:text-white">Agreement PDF</p><p className="font-mono text-xs text-zinc-500">File linked to this record</p></span></span>
                  <span className="flex items-center gap-2 text-sm text-primary dark:text-[#4edea3]"><Download className="h-4 w-4" /> {copyText('common.open')}</span>
                </a>
              ) : <div className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600 dark:bg-white/[0.04] dark:text-zinc-400">No PDF is linked to this agreement.</div>}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="activity" className="mt-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-white/[0.08] dark:bg-zinc-900/50">
            <h3 className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-white"><Clock className="h-5 w-5 text-primary" /> Agreement activity</h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">This view uses timestamps saved on the agreement, signature and payment records. Document views and downloads are not tracked here.</p>
            <div className="mt-5 divide-y divide-zinc-100 dark:divide-white/[0.06]">
              {[
                { id: 'created', at: agreement.createdAt, title: 'Agreement record created', detail: 'Record added to the tenant account' },
                ...agreement.signatures.map((signature) => ({
                  id: `signature-${signature.id}`,
                  at: signature.signedAt,
                  title: `${signature.role.replace(/_/g, ' ')} signature record present`,
                  detail: 'Timestamp saved on the signature record',
                })),
                ...agreement.transactions.map((transaction) => ({
                  id: `transaction-${transaction.id}`,
                  at: transaction.createdAt,
                  title: 'Payment transaction record',
                  detail: `${transaction.type.replace(/_/g, ' ')} · ${transaction.status.replace(/_/g, ' ')} · ${formatNairaFull(transaction.amount)}`,
                })),
              ]
                .filter((event) => !!event.at)
                .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
                .map((event) => (
                  <div key={event.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300"><Clock className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-zinc-900 dark:text-white">{event.title}</p>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{event.detail}</p>
                    </div>
                    <time className="shrink-0 text-right font-mono text-xs text-zinc-500">{formatDateLong(event.at)}</time>
                  </div>
                ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
