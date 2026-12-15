'use client';

import { useTranslations } from 'next-intl';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { base, Empty, Heading } from '../_finance/ui';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

type Source = {
  id: string;
  reference: string;
  transactionId: string;
  property: string;
  building: string | null;
  unit: string | null;
  period: string | null;
  collectionGrossKobo: string;
  originalKobo: string;
  disbursedKobo: string;
  remainingKobo: string;
  eligible: boolean;
  reason: string | null;
  landlord: {
    id: string;
    name: string;
    reference: string;
    verified: boolean;
    walletId: string | null;
    walletAvailable: boolean;
  };
  terms: {
    retainerType: string | null;
    retainerValue: string | null;
    whtRate: string | null;
    taxBase: string | null;
    ruleVersion: string | null;
    invoiceTotalKobo: string | null;
    invoiceVatKobo: string | null;
    reimbursementKobo: string | null;
    totalTaxBaseKobo: string | null;
    whtExemption: string | null;
  };
};
type WalletData = {
  balance: string;
  reserved: string;
  available: string;
  pendingKobo: string;
  locked: boolean;
  currency: string;
  refreshedAt: string;
};
type Split = {
  grossKobo: string;
  retainerKobo: string;
  whtKobo: string;
  taxBaseKobo: string;
  netKobo: string;
};
type Row = {
  id: string;
  reference: string;
  sourceId: string;
  sourceReference: string;
  property: string;
  landlordName: string;
  destinationWalletId: string;
  grossKobo: string;
  retainerKobo: string;
  whtKobo: string;
  netKobo: string;
  status: string;
  createdAt: string;
  narrative: string;
  initiatedByName: string;
  approvedByName: string | null;
  failedReason: string | null;
  purpose: string | null;
  internalNotes: string | null;
  reconciled: boolean | null;
};

const surface = 'ef-panel';
const input =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-500 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white';
const label = 'block text-sm font-medium text-zinc-800 dark:text-zinc-200';
const secondary = 'ef-btn';
const primary = 'ef-btn ef-primary';
const money = (kobo: string | bigint | number | null | undefined) =>
  `₦${(Number(kobo ?? 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const naira = (value: string | number) =>
  `₦${Number(value).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (value: string) =>
  new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
const num = (value: string) => Number(value.replace(/,/g, ''));
const statusName: Record<string, string> = {
  draft: 'Draft',
  awaiting_approval: 'Awaiting approval',
  approved: 'Approved',
  processing: 'Processing',
  successful: 'Successful',
  failed: 'Failed',
  reversed: 'Reversed',
};

function Line({
  title,
  value,
  strong = false,
}: {
  title: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 py-2 text-sm ${strong ? 'font-semibold text-zinc-950 dark:text-white' : 'text-zinc-600 dark:text-zinc-300'}`}
    >
      <span>{title}</span>
      <span className="text-right font-mono tabular-nums">{value}</span>
    </div>
  );
}

function History() {
  const copyText = useTranslations();

  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ view: 'history', page: String(page) });
        if (q) params.set('q', q);
        if (status) params.set('status', status);
        const response = await fetch(`/api/wallet/disburse?${params}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'History is unavailable.');
        setRows(data.items);
        setPages(data.pages);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [page, q, status]);
  return (
    <section className={`${surface} overflow-hidden`} aria-label="Disbursement history">
      <div className="flex flex-col gap-3 border-b border-zinc-200 p-5 sm:flex-row sm:items-center dark:border-zinc-800">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
          <input
            className={`${input} pl-9`}
            aria-label="Search disbursements"
            placeholder="Search reference, landlord or property"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className={`${input} sm:w-48`}
          aria-label="Filter transaction status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{copyText('common.allStatuses')}</option>
          {Object.entries(statusName).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="p-5 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {loading ? (
        <div className="space-y-3 p-5" aria-busy="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-12 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
          ))}
        </div>
      ) : error ? null : rows.length === 0 ? (
        <Empty
          icon={Wallet}
          title="No disbursements yet"
          reset={
            q || status
              ? () => {
                  setQ('');
                  setStatus('');
                  setPage(1);
                }
              : undefined
          }
        >
          <p>Completed and pending transfers will appear here.</p>
        </Empty>
      ) : (
        <div className="overflow-x-auto">
          <table data-records="" className="w-full min-w-[930px] text-left text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-300">
              <tr>
                {[
                  'Reference / date',
                  'Landlord / property',
                  'Gross',
                  'Deductions',
                  'Net',
                  'Status',
                  'Details',
                ].map((x) => (
                  <th key={x} scope="col" className="px-4 py-3 font-medium">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {rows.map((row) => (
                <tr key={row.id} className="align-top">
                  <td data-label="Reference" className="px-4 py-4">
                    <span className="font-mono font-medium text-zinc-900 dark:text-white">
                      {row.reference}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">
                      {date(row.createdAt)}
                    </span>
                  </td>
                  <td data-label="Beneficiary" className="px-4 py-4">
                    <span className="font-medium text-zinc-900 dark:text-white">
                      {row.landlordName}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">
                      {row.property}
                    </span>
                  </td>
                  <td data-label="Gross" className="px-4 py-4 font-mono tabular-nums">
                    {money(row.grossKobo)}
                  </td>
                  <td data-label="Deductions" className="px-4 py-4 font-mono tabular-nums">
                    {money(Number(row.retainerKobo) + Number(row.whtKobo))}
                  </td>
                  <td data-label="Net" className="px-4 py-4 font-mono font-semibold tabular-nums">
                    {money(row.netKobo)}
                  </td>
                  <td data-label="Status" className="px-4 py-4">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-medium ${row.status === 'successful' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : row.status === 'failed' || row.status === 'reversed' ? 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'}`}
                    >
                      {statusName[row.status] ?? row.status}
                    </span>
                  </td>
                  <td data-label="Details" className="px-4 py-4">
                    <button
                      className="inline-flex items-center gap-1 text-emerald-800 hover:underline dark:text-emerald-300"
                      aria-expanded={open === row.id}
                      onClick={() => setOpen(open === row.id ? null : row.id)}
                    >
                      {copyText('common.view')} <ChevronDown className="h-4 w-4" />
                    </button>
                    {open === row.id && (
                      <div className="mt-3 w-64 space-y-1 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-800">
                        <p>
                          {copyText('operations.source2')} <span className="font-mono">{row.sourceReference}</span>
                        </p>
                        <p>
                          Wallet: <span className="font-mono">{row.destinationWalletId}</span>
                        </p>
                        <p>Initiated by: {row.initiatedByName}</p>
                        <p>Approved by: {row.approvedByName ?? copyText('common.pending')}</p>
                        <p>Purpose: {row.purpose ?? 'Rent settlement'}</p>
                        <p>Narrative: {row.narrative}</p>
                        {row.internalNotes && <p>Internal note: {row.internalNotes}</p>}
                        {row.reconciled !== null && (
                          <p
                            className={
                              row.reconciled
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-red-700 dark:text-red-300'
                            }
                          >
                            Ledger reconciliation: {row.reconciled ? 'Matched' : copyText('operations.needsReview')}
                          </p>
                        )}
                        {row.failedReason && (
                          <p className="text-red-700 dark:text-red-300">{row.failedReason}</p>
                        )}
                        {row.status === 'successful' && (
                          <a
                            className="mt-2 inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                            href={`/api/wallet/disburse/${row.id}/receipt`}
                          >
                            <Download className="h-3.5 w-3.5" /> {copyText('workspace.downloadReceipt')}
                          </a>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3 text-sm dark:border-zinc-800">
        <span className="text-zinc-600 dark:text-zinc-400">
          {copyText('common.page')} {page} of {Math.max(pages, 1)}
        </span>
        <div className="flex gap-2">
          <button className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {copyText('common.previous')}
          </button>
          <button className={secondary} disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {copyText('common.next')}
          </button>
        </div>
      </div>
    </section>
  );
}

function DisbursementWorkspace() {
  const copyText = useTranslations();

  const search = useSearchParams();
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [items, setItems] = useState<Source[]>([]);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [initiatedBy, setInitiatedBy] = useState('');
  const [approvalLimit, setApprovalLimit] = useState('0');
  const [selectedId, setSelectedId] = useState('');
  const [sourceQuery, setSourceQuery] = useState('');
  const [remoteItems, setRemoteItems] = useState<Source[]>([]);
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [narrative, setNarrative] = useState('');
  const [notes, setNotes] = useState('');
  const [split, setSplit] = useState<Split | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState<'edit' | 'review' | 'done'>('edit');
  const [confirmed, setConfirmed] = useState(false);
  const [requestKey, setRequestKey] = useState('');
  const [result, setResult] = useState<{ reference: string; status: string } | null>(null);
  const prefill =
    search.get('source') || search.get('reference') || search.get('transactionId') || '';
  const load = useCallback(
    async (initial = false) => {
      if (initial) setLoading(true);
      else setRefreshing(true);
      setError('');
      try {
        const response = await fetch(
          `/api/wallet/disburse${prefill ? `?source=${encodeURIComponent(prefill)}` : ''}`,
          { cache: 'no-store' }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load disbursement details.');
        setItems(data.items);
        setWallet(data.wallet);
        setInitiatedBy(data.initiatedBy);
        setApprovalLimit(data.approvalLimitKobo);
        if (initial && prefill) {
          const match = (data.items as Source[]).find(
            (x) => x.id === prefill || x.reference === prefill || x.transactionId === prefill
          );
          if (match) setSelectedId(match.id);
          else
            setError(
              'The requested collection reference is invalid or unavailable. Select another eligible collection.'
            );
          window.history.replaceState(window.history.state, '', window.location.pathname);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [prefill]
  );
  useEffect(() => {
    load(true);
  }, [load]);
  useEffect(() => {
    if (sourceQuery.trim().length < 2) {
      setRemoteItems([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/wallet/disburse?q=${encodeURIComponent(sourceQuery.trim())}`,
          { cache: 'no-store', signal: controller.signal }
        );
        if (response.ok) setRemoteItems((await response.json()).items ?? []);
      } catch {
        /* Keep the initial collection list available if search fails. */
      }
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [sourceQuery]);
  const selected = items.find((x) => x.id === selectedId) ?? null;
  const matching = useMemo(
    () =>
      [...new Map([...items, ...remoteItems].map((x) => [x.id, x])).values()].filter((x) =>
        `${x.reference} ${x.transactionId} ${x.property} ${x.landlord.name} ${x.building ?? ''} ${x.unit ?? ''}`
          .toLowerCase()
          .includes(sourceQuery.toLowerCase())
      ),
    [items, remoteItems, sourceQuery]
  );
  const walletAvailableKobo = Math.max(0, Math.round(num(wallet?.available ?? '0') * 100));
  const maximumKobo = selected ? Math.min(Number(selected.remainingKobo), walletAvailableKobo) : 0;
  const disabledReason = !wallet
    ? 'Custody wallet is unavailable.'
    : wallet.locked
      ? 'Custody wallet is locked.'
      : !selected
        ? 'Select an eligible collection.'
        : selected.reason
          ? selected.reason
          : walletAvailableKobo <= 0
            ? 'No available custody funds remain after reservations.'
            : null;
  useEffect(() => {
    setSplit(null);
    setPreviewError('');
    if (!selected || !amount || num(amount) <= 0) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/wallet/disburse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'preview',
            sourceId: selected.id,
            amount: amount.replace(/,/g, ''),
          }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Preview unavailable.');
        setSplit(data.split);
      } catch (e) {
        if (!controller.signal.aborted) setPreviewError((e as Error).message);
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [selected, amount]);
  const enterReview = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (
      disabledReason ||
      !split ||
      !narrative.trim() ||
      Number(split.grossKobo) > maximumKobo ||
      Number(split.grossKobo) !== Math.round(num(amount) * 100)
    ) {
      setError(
        disabledReason || previewError || 'Enter a valid amount and remittance description.'
      );
      return;
    }
    setRequestKey(crypto.randomUUID());
    setConfirmed(false);
    setStage('review');
  };
  const confirm = async () => {
    if (!confirmed || !selected || !split || !requestKey) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch('/api/wallet/disburse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceId: selected.id,
          idempotencyKey: requestKey,
          amount: amount.replace(/,/g, ''),
          narrative: narrative.trim(),
          purpose: purpose.trim(),
          internalNotes: notes.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Disbursement request failed.');
      setResult(data.item);
      setStage('done');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };
  const reset = () => {
    setStage('edit');
    setSelectedId('');
    setAmount('');
    setPurpose('');
    setNarrative('');
    setNotes('');
    setSplit(null);
    setResult(null);
    setRequestKey('');
  };

  return (
    <div className="ef ef-transfer">
      <Heading
        title={copyText('navigation.disbursements')}
        description="Review deductions and transfer a landlord’s share of cleared rent."
      >
        <Link href={base + '/collections'} className={secondary}>
          <ArrowLeft />
          {copyText('navigation.collections')}
        </Link>
      </Heading>
      <nav className="ef-tabs" aria-label="Disbursement views">
        <button aria-pressed={tab === 'new'} onClick={() => setTab('new')}>
          {stage === 'review'
            ? 'Review transfer'
            : stage === 'done'
              ? 'Transfer status'
              : 'New disbursement'}
        </button>
        <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>
          {copyText('operations.history')}
        </button>
      </nav>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {tab === 'history' ? (
        <History />
      ) : loading ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy="true">
          <div className="h-[560px] animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-72 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        </div>
      ) : stage === 'done' ? (
        <section className={`${surface} max-w-2xl p-6`} role="status">
          <CheckCircle2 className="h-7 w-7 text-emerald-700 dark:text-emerald-300" />
          <h2 className="mt-3 text-xl font-semibold text-zinc-950 dark:text-white">
            {result?.status === 'successful' ? 'Transfer successful' : 'Awaiting approval'}
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            {result?.status === 'successful'
              ? 'The landlord wallet has been credited and both wallet entries were recorded.'
              : 'The requested amount is reserved. An administrator must approve it before the landlord wallet is credited.'}
          </p>
          <p className="mt-3 font-mono text-sm text-zinc-900 dark:text-white">
            {result?.reference}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button className={primary} onClick={reset}>
              New disbursement
            </button>
            <button className={secondary} onClick={() => setTab('history')}>
              View history
            </button>
          </div>
        </section>
      ) : (
        <div className="ef-charts">
          <div className={`${surface} overflow-hidden`}>
            <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-zinc-950 dark:text-white">
                  {stage === 'review' ? 'Review transfer' : 'Transfer details'}
                </h2>
                <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {stage === 'review'
                    ? 'Confirmation required'
                    : approvalLimit === '0'
                      ? 'Approval required'
                      : `Auto approval up to ${money(approvalLimit)}`}
                </span>
              </div>
            </div>
            {stage === 'review' && selected && split ? (
              <div className="space-y-5 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-zinc-500">Source collection</p>
                    <p className="font-mono text-sm font-medium text-zinc-900 dark:text-white">
                      {selected.reference}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {selected.property} · {selected.period ?? 'Rental period not recorded'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">Landlord beneficiary</p>
                    <p className="text-sm font-medium text-zinc-900 dark:text-white">
                      {selected.landlord.name}
                    </p>
                    <p className="break-all font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {copyText('navigation.wallet')} {selected.landlord.walletId}
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-zinc-100 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  <Line title="Gross disbursement" value={money(split.grossKobo)} />
                  <Line title="Management retainer" value={`− ${money(split.retainerKobo)}`} />
                  <Line title="VAT-exclusive WHT base" value={money(split.taxBaseKobo)} />
                  <Line title="Withholding tax" value={`− ${money(split.whtKobo)}`} />
                  <Line title="Other adjustments" value={money(0)} />
                  <Line title="Net landlord payment" value={money(split.netKobo)} strong />
                </div>
                <div className="space-y-1 text-sm">
                  <p>
                    <span className="text-zinc-500">Purpose:</span>{' '}
                    {purpose || selected.period || 'Rent settlement'}
                  </p>
                  <p>
                    <span className="text-zinc-500">Remittance:</span> {narrative}
                  </p>
                  <p>
                    <span className="text-zinc-500">Initiated by:</span> {initiatedBy}
                  </p>
                  <p>
                    <span className="text-zinc-500">Route:</span> Custody wallet → landlord platform
                    wallet
                  </p>
                </div>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-700"
                  />
                  <span>I have checked the source, beneficiary, deductions and net amount.</span>
                </label>
                <div className="flex flex-wrap justify-between gap-3">
                  <button
                    className={secondary}
                    onClick={() => {
                      setStage('edit');
                      setConfirmed(false);
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" /> {copyText('workflow.edit')}
                  </button>
                  <button className={primary} disabled={!confirmed || submitting} onClick={confirm}>
                    {submitting ? copyText('common.submitting') : 'Confirm disbursement'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={enterReview}
                className="divide-y divide-zinc-200 dark:divide-zinc-800"
              >
                <section className="space-y-4 p-5">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Source of funds
                    </h3>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Choose a cleared managed rent collection. Its landlord share limits this
                      transfer.
                    </p>
                  </div>
                  {items.length === 0 && !sourceQuery ? (
                    <div className="rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {error
                        ? 'Unable to load collections. Refresh the custody data to retry.'
                        : 'No eligible collections yet. Check again after a rent payment clears.'}
                    </div>
                  ) : (
                    <>
                      <label className={label} htmlFor="source-search">
                        Search collections
                      </label>
                      <div className="relative">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          id="source-search"
                          className={`${input} pl-9`}
                          value={sourceQuery}
                          onChange={(e) => setSourceQuery(e.target.value)}
                          placeholder="Reference, transaction ID, property or landlord"
                        />
                      </div>
                      <div
                        aria-label="Source collections"
                        className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-zinc-200 p-1 dark:border-zinc-700"
                      >
                        {matching.slice(0, 15).map((source) => (
                          <button
                            key={source.id}
                            type="button"
                            aria-pressed={selectedId === source.id}
                            onClick={() => {
                              setItems((current) =>
                                current.some((x) => x.id === source.id)
                                  ? current
                                  : [source, ...current]
                              );
                              setSelectedId(source.id);
                              setAmount('');
                              setSplit(null);
                            }}
                            className={`flex w-full items-start justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-zinc-800 ${selectedId === source.id ? 'bg-emerald-50 dark:bg-emerald-950/40' : ''}`}
                          >
                            <span>
                              <span className="block font-mono font-medium text-zinc-900 dark:text-white">
                                {source.reference}
                              </span>
                              <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                                {source.property} · {source.landlord.name}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-xs text-zinc-800 dark:text-zinc-200">
                              {money(source.remainingKobo)}
                            </span>
                          </button>
                        ))}
                        {matching.length === 0 && (
                          <p className="p-3 text-sm text-zinc-600 dark:text-zinc-400">
                            No collections match this search.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                  {selected && (
                    <div className="grid gap-x-4 rounded-lg bg-zinc-50 p-3 text-xs sm:grid-cols-2 dark:bg-zinc-800/60">
                      <Line
                        title="Invoice total collected"
                        value={money(selected.collectionGrossKobo)}
                      />
                      {selected.terms.invoiceVatKobo !== null && (
                        <Line title="Invoice VAT" value={money(selected.terms.invoiceVatKobo)} />
                      )}
                      {selected.terms.reimbursementKobo !== null && (
                        <Line
                          title="Documented reimbursements"
                          value={money(selected.terms.reimbursementKobo)}
                        />
                      )}
                      {selected.terms.totalTaxBaseKobo !== null && (
                        <Line
                          title="VAT-exclusive invoice WHT base"
                          value={money(selected.terms.totalTaxBaseKobo)}
                        />
                      )}
                      <Line
                        title="Landlord share in custody"
                        value={money(selected.originalKobo)}
                      />
                      <Line title="Previously allocated" value={money(selected.disbursedKobo)} />
                      <Line
                        title="Remaining eligible"
                        value={money(selected.remainingKobo)}
                        strong
                      />
                      <p className="self-center text-zinc-600 dark:text-zinc-400">
                        {selected.building ?? selected.property}
                        {selected.unit ? ` · Unit ${selected.unit}` : ''} ·{' '}
                        {selected.period ?? 'Period unavailable'}
                      </p>
                    </div>
                  )}
                </section>
                <section className="space-y-3 p-5">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Landlord beneficiary
                    </h3>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Beneficiary details come from the collection and cannot be changed here.
                    </p>
                  </div>
                  {selected ? (
                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs text-zinc-500">{copyText('navigation.landlord')}</p>
                        <p className="font-medium text-zinc-900 dark:text-white">
                          {selected.landlord.name}
                        </p>
                        <p className="break-all font-mono text-xs text-zinc-600 dark:text-zinc-400">
                          {selected.landlord.reference}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-zinc-500">Destination platform wallet</p>
                        <p className="break-all font-mono text-zinc-900 dark:text-white">
                          {selected.landlord.walletId ?? copyText('common.unavailable')}
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          {selected.landlord.verified ? copyText('common.identityVerified') : 'Identity unverified'}{' '}
                          ·{' '}
                          {selected.landlord.walletAvailable
                            ? 'Wallet active'
                            : 'Wallet unavailable'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Select a source to view the beneficiary.
                    </p>
                  )}
                  {selected?.reason && (
                    <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                      {selected.reason}
                    </p>
                  )}
                </section>
                <section className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Disbursement amount
                      </h3>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        Partial transfers are supported. Maximum: {money(maximumKobo)}.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="text-sm font-medium text-emerald-800 hover:underline disabled:text-zinc-400 dark:text-emerald-300"
                      disabled={maximumKobo <= 0}
                      onClick={() => setAmount((maximumKobo / 100).toFixed(2))}
                    >
                      Use full eligible balance
                    </button>
                  </div>
                  <label htmlFor="amount" className={label}>
                    Gross amount to disburse
                  </label>
                  <div className="flex">
                    <span className="flex items-center rounded-l-lg border border-r-0 border-zinc-300 bg-zinc-50 px-3 text-sm font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      NGN ₦
                    </span>
                    <input
                      id="amount"
                      inputMode="decimal"
                      className={`${input} rounded-l-none font-mono`}
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => {
                        setAmount(e.target.value.replace(/[^\d.,]/g, ''));
                        setStage('edit');
                      }}
                      onBlur={() => {
                        if (amount && Number.isFinite(num(amount)))
                          setAmount(num(amount).toFixed(2));
                      }}
                    />
                  </div>
                  {Number(amount.replace(/,/g, '')) * 100 > maximumKobo && (
                    <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                      Amount exceeds this collection’s available balance.
                    </p>
                  )}
                  {previewError && (
                    <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                      {previewError}
                    </p>
                  )}
                </section>
                <section className="space-y-3 p-5">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Settlement calculation
                    </h3>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Calculated on the server using the landlord mandate and approved tax
                      configuration.
                    </p>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    <Line title="Gross eligible amount" value={money(split?.grossKobo)} />
                    <Line
                      title={`Management retainer${selected?.terms.retainerValue ? ` (${selected.terms.retainerValue}${selected.terms.retainerType === 'fixed' ? ' NGN fixed' : '%'})` : ''}`}
                      value={`− ${money(split?.retainerKobo)}`}
                    />
                    <Line
                      title={`WHT${selected?.terms.whtRate ? ` (${selected.terms.whtRate}% of VAT-exclusive rent)` : ''}`}
                      value={`− ${money(split?.whtKobo)}`}
                    />
                    <Line
                      title="VAT-exclusive WHT base for this transfer"
                      value={money(split?.taxBaseKobo)}
                    />
                    <Line title="Other authorised deductions" value={money(0)} />
                    <Line
                      title="Total deductions"
                      value={money(split ? Number(split.retainerKobo) + Number(split.whtKobo) : 0)}
                    />
                    <Line title="Net payable to landlord" value={money(split?.netKobo)} strong />
                  </div>
                  <p className="rounded-lg bg-zinc-50 p-3 text-xs leading-5 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    The retainer remains in the manager wallet as earned funds. WHT remains in the
                    manager wallet as a reserved tax liability pending remittance. The net amount is
                    credited to the landlord wallet.
                  </p>
                </section>
                <section className="space-y-3 p-5">
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                    Remittance details
                  </h3>
                  <label htmlFor="purpose" className={label}>
                    Rental period or payment purpose
                  </label>
                  <input
                    id="purpose"
                    className={input}
                    maxLength={120}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder={selected?.period || 'e.g. December 2026 rent'}
                  />
                  <label htmlFor="narrative" className={label}>
                    Remittance description
                  </label>
                  <input
                    id="narrative"
                    className={input}
                    maxLength={240}
                    required
                    value={narrative}
                    onChange={(e) => setNarrative(e.target.value)}
                    placeholder="Shown in the landlord transaction record"
                  />
                  <label htmlFor="notes" className={label}>
                    Internal notes <span className="font-normal text-zinc-500">{copyText('workspace.optional')}</span>
                  </label>
                  <textarea
                    id="notes"
                    className={input}
                    rows={2}
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Only visible in internal history"
                  />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    A unique transaction reference is generated when you confirm.
                  </p>
                </section>
                <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <Link
                    href="/dashboard/estate-manager/collections"
                    className="text-sm text-zinc-600 hover:underline dark:text-zinc-400"
                  >
                    Back to collections
                  </Link>
                  <div className="text-right">
                    {disabledReason && (
                      <p className="mb-2 max-w-xs text-xs text-zinc-600 dark:text-zinc-400">
                        {disabledReason}
                      </p>
                    )}
                    <button
                      type="submit"
                      className={primary}
                      disabled={
                        !!disabledReason ||
                        !split ||
                        !narrative.trim() ||
                        Number(split.grossKobo) > maximumKobo ||
                        Number(split.grossKobo) !== Math.round(num(amount) * 100)
                      }
                    >
                      Review disbursement <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
          <aside className="space-y-4 ">
            <section className={`${surface} p-5`}>
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                  <Wallet className="h-4 w-4" /> Custody wallet
                </h2>
                <button
                  className="rounded p-1 text-zinc-600 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  aria-label="Refresh custody wallet"
                  onClick={() => load()}
                  disabled={refreshing}
                >
                  <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <p className="mt-4 text-xs text-zinc-600 dark:text-zinc-400">
                Available for new allocations
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                {wallet ? naira(wallet.available) : '—'}
              </p>
              <div className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
                <Line title="Total balance" value={wallet ? naira(wallet.balance) : '—'} />
                <Line
                  title="Pending settlements"
                  value={wallet ? money(wallet.pendingKobo) : '—'}
                />
                <Line
                  title="Reserved funds (all purposes)"
                  value={wallet ? naira(wallet.reserved) : '—'}
                />
                <Line
                  title="Wallet status"
                  value={wallet?.locked ? 'Locked' : wallet ? 'Active' : 'Unavailable'}
                />
              </div>
              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                Refreshed {wallet ? date(wallet.refreshedAt) : '—'}
              </p>
            </section>
            <section className={`${surface} p-5`}>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Settlement preview
              </h2>
              <p className="mt-1 truncate text-xs text-zinc-600 dark:text-zinc-400">
                {selected
                  ? `${selected.reference} · ${selected.landlord.name}`
                  : 'Select a source to see the transfer'}
              </p>
              <div className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                <Line title={copyText('operations.gross')} value={money(split?.grossKobo)} />
                <Line title="Retainer" value={money(split?.retainerKobo)} />
                <Line title="WHT" value={money(split?.whtKobo)} />
                <Line title="Other deductions" value={money(0)} />
                <Line title="Net entitlement" value={money(split?.netKobo)} strong />
              </div>
              <p className="mt-3 break-all text-xs text-zinc-600 dark:text-zinc-400">
                Destination: {selected?.landlord.walletId ?? 'No wallet selected'}
              </p>
            </section>
            <div className="flex gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs leading-5 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Balances and beneficiary eligibility are checked again when you confirm.
                Transactions above your approval limit remain reserved until reviewed.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default function DisbursementsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-600">Loading disbursements…</div>}>
      <DisbursementWorkspace />
    </Suspense>
  );
}
