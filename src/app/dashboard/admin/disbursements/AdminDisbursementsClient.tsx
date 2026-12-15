'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Item = { id: string; reference: string; sourceReference: string; property: string; landlordName: string; grossKobo: string; retainerKobo: string; whtKobo: string; netKobo: string; status: string; initiatedByName: string; approvedByName: string | null; destinationWalletId: string; narrative: string; createdAt: string; reconciled: boolean | null };
const money = (value: string) => `₦${(Number(value) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const button = 'rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';

export default function AdminDisbursementsClient() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [status, setStatus] = useState('awaiting_approval');
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [working, setWorking] = useState('');
  const [reviewId, setReviewId] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/wallet/disburse?view=approvals&status=${encodeURIComponent(status)}&page=${page}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load approvals.');
      setItems(data.items); setPages(data.pages);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [status, page]);
  useEffect(() => { load(); }, [load]);
  const act = async (item: Item, action: 'approve' | 'reject' | 'reverse') => {
    setWorking(item.id); setError('');
    try {
      const response = await fetch('/api/wallet/disburse', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, action, reason }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The approval action failed.');
      setReviewId(''); setReason(''); setConfirmed(false); await load();
    } catch (e) { setError((e as Error).message); }
    finally { setWorking(''); }
  };
  return <main className="mx-auto max-w-[1200px] space-y-5"><div><nav className="text-xs text-zinc-600 dark:text-zinc-400"><Link href="/dashboard/admin/payments" className="hover:underline">{copyText('navigation.payments')}</Link> / Disbursement approvals</nav><h1 className="mt-3 text-2xl font-semibold text-zinc-950 dark:text-white">Landlord disbursement approvals</h1><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Review source, beneficiary and settlement figures before releasing reserved funds to a landlord wallet.</p></div>
    <div className="flex flex-wrap gap-2"><select className={`${button} min-w-44`} aria-label="Filter disbursement status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="awaiting_approval">Awaiting approval</option><option value="successful">{copyText('operations.successful')}</option><option value="failed">{copyText('common.failed')}</option><option value="reversed">Reversed</option></select><button className={button} onClick={load}>{copyText('common.refresh')}</button><Link href="/dashboard/admin/disbursements/tax-review" className={button}>Review collection tax facts</Link></div>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">{loading ? <div className="p-8 text-sm text-zinc-600">Loading disbursements…</div> : error ? null : items.length === 0 ? <div className="p-10 text-center text-sm text-zinc-600 dark:text-zinc-400">No disbursements in this status.</div> : <div className="divide-y divide-zinc-200 dark:divide-zinc-800">{items.map(item => <article key={item.id} className="p-5"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-mono text-sm font-semibold text-zinc-950 dark:text-white">{item.reference}</h2><p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{item.sourceReference} · {item.property} · {new Date(item.createdAt).toLocaleString(regionTag)}</p></div><span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{item.status.replace('_', ' ')}</span></div><div className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-xs text-zinc-500">Landlord / destination</p><p className="font-medium text-zinc-900 dark:text-white">{item.landlordName}</p><p className="break-all font-mono text-xs text-zinc-600 dark:text-zinc-400">{item.destinationWalletId}</p></div><div><p className="text-xs text-zinc-500">Gross / deductions</p><p className="font-mono">{money(item.grossKobo)}</p><p className="font-mono text-xs text-zinc-600 dark:text-zinc-400">Retainer {money(item.retainerKobo)} · WHT {money(item.whtKobo)}</p></div><div><p className="text-xs text-zinc-500">Net wallet credit</p><p className="font-mono font-semibold text-zinc-950 dark:text-white">{money(item.netKobo)}</p></div><div><p className="text-xs text-zinc-500">Initiated / approved</p><p>{item.initiatedByName}</p><p className="text-xs text-zinc-600 dark:text-zinc-400">{item.approvedByName ?? 'Not yet approved'}</p></div></div><p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">Remittance: {item.narrative}</p>
      {reviewId === item.id ? <div className="mt-4 space-y-3 rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800"><label className="flex items-start gap-2 text-sm text-zinc-800 dark:text-zinc-200"><input type="checkbox" className="mt-1 accent-emerald-700" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I verified this collection, landlord wallet and the net amount.</label><input className="w-full rounded-lg border border-zinc-300 p-2 text-sm dark:border-zinc-700 dark:bg-zinc-900" placeholder={item.status === 'awaiting_approval' ? 'Reason for rejection (if rejecting)' : 'Reason for reversal'} value={reason} onChange={e => setReason(e.target.value)} /><div className="flex flex-wrap gap-2"><button className={button} disabled={!!working} onClick={() => { setReviewId(''); setReason(''); setConfirmed(false); }}>{copyText('common.cancel')}</button>{item.status === 'awaiting_approval' ? <><button className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50" disabled={!!working || !confirmed} onClick={() => act(item, 'approve')}>{working ? copyText('operations.processing') : 'Approve and transfer'}</button><button className={button} disabled={!!working || !reason.trim()} onClick={() => act(item, 'reject')}>Reject request</button></> : <button className={button} disabled={!!working || !reason.trim() || !confirmed} onClick={() => act(item, 'reverse')}>Confirm reversal</button>}</div></div> : <div className="mt-4 flex gap-2">{item.status === 'awaiting_approval' && <button className={button} onClick={() => { setReviewId(item.id); setConfirmed(false); }}>Review request</button>}{item.status === 'successful' && <><a className={button} href={`/api/wallet/disburse/${item.id}/receipt`}>{copyText('workspace.downloadReceipt')}</a><button className={button} onClick={() => { setReviewId(item.id); setConfirmed(false); }}>Review reversal</button></>}</div>}
      {item.reconciled !== null && <p className={`mt-3 text-xs ${item.reconciled ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>Ledger reconciliation: {item.reconciled ? 'Matched' : copyText('operations.needsReview')}</p>}
    </article>)}</div>}<div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3 text-sm dark:border-zinc-800"><span>{copyText('common.page')} {page} of {Math.max(pages, 1)}</span><div className="flex gap-2"><button className={button} disabled={page <= 1} onClick={() => setPage(page - 1)}>{copyText('common.previous')}</button><button className={button} disabled={page >= pages} onClick={() => setPage(page + 1)}>{copyText('common.next')}</button></div></div></section>
  </main>;
}
