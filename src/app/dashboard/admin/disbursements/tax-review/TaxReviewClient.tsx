'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Assessment = {
  invoiceTotalKobo: string; vatKobo: string; reimbursementKobo: string; taxableBaseKobo: string;
  payerRequiredToWithhold: boolean; payerSmallCompany: boolean; monthlyTransactionValueKobo: string | null;
  recipientKind: string; recipientResidency: string; recipientTinValid: boolean;
  standardRate: string; appliedRate: string; ruleVersion: string; exemption: string | null;
  evidenceReference: string; reviewedAt: string;
};
type Collection = { id: string; reference: string | null; amount: string; createdAt: string;
  payee: { fullName: string }; listing: { title: string } | null; taxAssessment: Assessment | null };

const field = 'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white';
const label = 'block text-sm font-medium text-zinc-800 dark:text-zinc-200';
const secondary = 'rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200';
const money = (kobo: string) => `₦${(Number(kobo) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const amount = (kobo: string | null | undefined) => kobo == null ? '' : (Number(kobo) / 100).toFixed(2);

export default function TaxReviewClient() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [items, setItems] = useState<Collection[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [selected, setSelected] = useState<Collection | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [vatMode, setVatMode] = useState('');
  const [vatAmount, setVatAmount] = useState('');
  const [reimbursementAmount, setReimbursementAmount] = useState('');
  const [recipientKind, setRecipientKind] = useState('');
  const [recipientResidency, setRecipientResidency] = useState('');
  const [recipientTinValid, setRecipientTinValid] = useState('');
  const [payerRequiredToWithhold, setPayerRequiredToWithhold] = useState('');
  const [payerSmallCompany, setPayerSmallCompany] = useState('');
  const [monthlyTransactionValue, setMonthlyTransactionValue] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (q.trim()) params.set('q', q.trim());
      const response = await fetch(`/api/wallet/disburse/tax-assessments?${params}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load collections.');
      setItems(data.items); setPages(data.pages);
    } catch (cause) { setError((cause as Error).message); }
    finally { setLoading(false); }
  }, [q, page]);
  useEffect(() => { const timer = setTimeout(load, 180); return () => clearTimeout(timer); }, [load]);

  const open = (item: Collection) => {
    const review = item.taxAssessment;
    setSelected(item); setError(''); setNotice(''); setConfirmed(false);
    setVatMode(review ? review.vatKobo === '0' ? 'none' : 'stated' : '');
    setVatAmount(review ? amount(review.vatKobo) : '');
    setReimbursementAmount(review ? amount(review.reimbursementKobo) : '');
    setRecipientKind(review?.recipientKind ?? '');
    setRecipientResidency(review?.recipientResidency ?? '');
    setRecipientTinValid(review ? String(review.recipientTinValid) : '');
    setPayerRequiredToWithhold(review ? String(review.payerRequiredToWithhold) : '');
    setPayerSmallCompany(review ? String(review.payerSmallCompany) : '');
    setMonthlyTransactionValue(review ? amount(review.monthlyTransactionValueKobo) : '');
    setEvidenceReference(review?.evidenceReference ?? '');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !confirmed || !vatMode || !recipientKind || !recipientResidency || !recipientTinValid
      || !payerRequiredToWithhold || !payerSmallCompany || !reimbursementAmount
      || (vatMode === 'stated' && !vatAmount) || (payerSmallCompany === 'true' && !monthlyTransactionValue)) {
      setError('Review every tax fact and confirm the supporting evidence.'); return;
    }
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/wallet/disburse/tax-assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        sourceId: selected.id, vatMode, vatAmount, reimbursementAmount, recipientKind, recipientResidency,
        recipientTinValid: recipientTinValid === 'true', payerRequiredToWithhold: payerRequiredToWithhold === 'true',
        payerSmallCompany: payerSmallCompany === 'true', monthlyTransactionValue, evidenceReference,
      }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save tax review.');
      setNotice(`${selected.reference ?? selected.id} reviewed: ${data.assessment.appliedRate}% WHT on ${money(data.assessment.taxableBaseKobo)}.`);
      setSelected(null); await load();
    } catch (cause) { setError((cause as Error).message); }
    finally { setSaving(false); }
  };

  return <main className="mx-auto max-w-[1180px] space-y-5 px-4 py-6 sm:px-6">
    <header><Link href="/dashboard/admin/disbursements" className="text-sm text-emerald-800 hover:underline dark:text-emerald-300">← Disbursement approvals</Link><h1 className="mt-3 text-2xl font-semibold text-zinc-950 dark:text-white">Collection tax review</h1><p className="mt-1 max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">Confirm the invoice breakdown, payer duty and landlord tax facts before a managed rent collection can be disbursed. The server selects the WHT rate from the effective schedule.</p></header>
    <div className="flex gap-2"><input className={field} aria-label="Search managed collections" placeholder="Collection reference, property or landlord" value={q} onChange={event => { setQ(event.target.value); setPage(1); }} /><button type="button" className={secondary} onClick={load}>{copyText('common.refresh')}</button></div>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p>}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" aria-label="Managed collections">
        {loading ? <p className="p-5 text-sm text-zinc-600" aria-busy="true">Loading collections…</p> : error ? null : items.length === 0 ? <p className="p-8 text-center text-sm text-zinc-600">No managed rent collections found.</p> : <div className="divide-y divide-zinc-100 dark:divide-zinc-800">{items.map(item => <button key={item.id} type="button" onClick={() => open(item)} className={`flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:bg-zinc-800 ${selected?.id === item.id ? 'bg-emerald-50 dark:bg-emerald-950/30' : ''}`}><span><span className="block font-mono text-sm font-semibold text-zinc-950 dark:text-white">{item.reference ?? item.id}</span><span className="mt-1 block text-sm text-zinc-600 dark:text-zinc-300">{item.listing?.title ?? copyText('common.property')} · {item.payee.fullName}</span><span className="mt-1 block text-xs text-zinc-500">{new Date(item.createdAt).toLocaleDateString(regionTag)} · {item.taxAssessment ? `Reviewed at ${item.taxAssessment.appliedRate}%` : 'Needs tax review'}</span></span><span className="shrink-0 font-mono text-sm font-semibold">{money(item.amount)}</span></button>)}</div>}
        <div className="flex items-center justify-between border-t border-zinc-200 p-3 text-sm dark:border-zinc-800"><span>{copyText('common.page')} {page} of {Math.max(pages, 1)}</span><div className="flex gap-2"><button className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>{copyText('common.previous')}</button><button className={secondary} disabled={page >= pages} onClick={() => setPage(page + 1)}>{copyText('common.next')}</button></div></div>
      </section>
      <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900" aria-label="Tax assessment">
        {!selected ? <><h2 className="font-semibold text-zinc-950 dark:text-white">Review a collection</h2><p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Select a collection and compare each entry with its invoice and verified tax records. No rate or tax base is accepted from the landlord or tenant browser.</p></> : <form onSubmit={save} className="space-y-4"><div><h2 className="font-semibold text-zinc-950 dark:text-white">{selected.reference ?? selected.id}</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Collected invoice total: {money(selected.amount)}</p></div>
          <div><label className={label} htmlFor="vat-mode">VAT treatment</label><select id="vat-mode" className={field} value={vatMode} onChange={event => setVatMode(event.target.value)} required><option value="">Select from invoice</option><option value="none">No VAT charged</option><option value="stated">VAT stated on invoice</option><option value="inclusive">Total includes VAT at 7.5%</option></select></div>
          {vatMode === 'stated' && <div><label className={label} htmlFor="vat-amount">Invoice VAT (NGN)</label><input id="vat-amount" className={field} inputMode="decimal" value={vatAmount} onChange={event => setVatAmount(event.target.value)} required /></div>}
          <div><label className={label} htmlFor="reimbursements">Separately documented reimbursements (NGN)</label><input id="reimbursements" className={field} inputMode="decimal" placeholder="Enter 0 if none" value={reimbursementAmount} onChange={event => setReimbursementAmount(event.target.value)} required /></div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label className={label} htmlFor="kind">Landlord recipient</label><select id="kind" className={field} value={recipientKind} onChange={event => setRecipientKind(event.target.value)} required><option value="">{copyText('workspace.select')}</option><option value="corporate">Corporate</option><option value="non_corporate">Non-corporate</option></select></div><div><label className={label} htmlFor="residency">Landlord residency</label><select id="residency" className={field} value={recipientResidency} onChange={event => setRecipientResidency(event.target.value)} required><option value="">{copyText('workspace.select')}</option><option value="resident">Resident</option><option value="non_resident">Non-resident</option></select></div></div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label className={label} htmlFor="tin">Landlord TIN validated?</label><select id="tin" className={field} value={recipientTinValid} onChange={event => setRecipientTinValid(event.target.value)} required><option value="">{copyText('workspace.select')}</option><option value="true">{copyText('common.yes')}</option><option value="false">{copyText('common.no')}</option></select></div><div><label className={label} htmlFor="duty">Payer required to withhold?</label><select id="duty" className={field} value={payerRequiredToWithhold} onChange={event => setPayerRequiredToWithhold(event.target.value)} required><option value="">{copyText('workspace.select')}</option><option value="true">{copyText('common.yes')}</option><option value="false">{copyText('common.no')}</option></select></div></div>
          <div><label className={label} htmlFor="small-company">Payer verified as a small company?</label><select id="small-company" className={field} value={payerSmallCompany} onChange={event => setPayerSmallCompany(event.target.value)} required><option value="">{copyText('workspace.select')}</option><option value="true">{copyText('common.yes')}</option><option value="false">{copyText('common.no')}</option></select></div>
          {payerSmallCompany === 'true' && <div><label className={label} htmlFor="monthly-value">Verified calendar-month transaction value (NGN)</label><input id="monthly-value" className={field} inputMode="decimal" value={monthlyTransactionValue} onChange={event => setMonthlyTransactionValue(event.target.value)} required /><p className="mt-1 text-xs text-zinc-500">The 2024 regulations use a ₦2 million monthly threshold; a 2027 schedule requires separate approval.</p></div>}
          <div><label className={label} htmlFor="evidence">Invoice and tax evidence reference</label><input id="evidence" className={field} maxLength={240} minLength={8} value={evidenceReference} onChange={event => setEvidenceReference(event.target.value)} placeholder="Document ID or approved review reference" required /></div>
          <label className="flex items-start gap-2 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} className="mt-1 accent-emerald-700" /><span>I verified the invoice, reimbursements, payer duty, TIN and evidence. No WHT was deducted at tenant payment.</span></label>
          <div className="flex justify-between gap-3"><button type="button" className={secondary} onClick={() => setSelected(null)}>{copyText('common.cancel')}</button><button type="submit" disabled={saving || !confirmed} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? copyText('common.saving') : 'Save tax review'}</button></div>
        </form>}
      </section>
    </div>
  </main>;
}
