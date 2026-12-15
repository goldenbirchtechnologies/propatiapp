'use client';

import { useTranslations } from 'next-intl';
import { money } from '../_finance/model';

import { useState } from 'react';
import { CheckCircle2, Clock3, Printer, ReceiptText, XCircle } from 'lucide-react';
import { isConfirmedPayment } from '@/lib/tenant-payments';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Facts, SearchBox } from '../_portfolio/Workspace';
import { count, date, label } from '../_portfolio/model';
import { Blank, Export, Filter } from '../_rental/Shared';
import {
  Finance,
  Ledger,
  NoMatches,
  PaymentStatus,
  Result,
  Summary,
  useRecords,
  s,
  r,
  f,
} from '../_finance/Finance';

type Payment = {
  id: string;
  reference: string;
  createdAt: string;
  payer?: { fullName: string; rcNumber?: string };
  listing?: { title: string };
  unitName?: string;
  amount: number;
  type: string;
  description?: string;
  status: string;
};
const statusGroup = (row: Payment) =>
  isConfirmedPayment(row.status)
    ? 'confirmed'
    : row.status === 'pending'
      ? 'pending'
      : 'unsuccessful';
function ReceiptDownload({ row }: { row: Payment }) {
  const copyText = useTranslations();

  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch('/api/payments/transactions/' + row.id + '/receipt', {
        cache: 'no-store',
      });
      if (!res.ok || !res.headers.get('content-type')?.includes('pdf')) throw Error();
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = (row.reference || row.id) + '.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className={s.link} disabled={busy} onClick={download}>
        {busy ? copyText('common.preparing') : 'PDF'}
      </button>
      {error && (
        <span className={f.error} role="alert">
          Download failed. Try again.
        </span>
      )}
    </>
  );
}

export default function LandlordReceiptsClient() {
  const copyText = useTranslations();

  const state = useRecords<Payment[]>(
    '/api/payments/transactions?limit=100',
    [],
    'Could not load payment records.',
  );
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [modal, setModal] = useState<Payment | null>(null);
  const rows = state.data;
  const confirmed = rows.filter((t) => isConfirmedPayment(t.status));
  const sum = (list: Payment[]) => money(list.reduce((n, t) => n + t.amount, 0) / 100);
  const csv = (t: Payment) => [
    t.reference || t.id,
    date(t.createdAt),
    t.payer?.fullName,
    t.payer?.rcNumber,
    t.listing?.title,
    t.unitName,
    label(t.type),
    t.description,
    t.amount / 100,
    t.status,
  ];
  const filtered = rows.filter(
    (t) =>
      (!type || t.type === type) &&
      (!status || statusGroup(t) === status) &&
      csv(t).join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Finance
      title={copyText('navigation.receipts')}
      description="Find payment records and download receipts for confirmed payments."
      actions={
        <>
          <button className={s.btn} disabled={!filtered.length} onClick={() => window.print()}>
            <Printer size={16} />
            Print page
          </button>
          <Export
            name="receipts"
            rows={[
              [
                'Reference',
                'Date',
                'Payer',
                'RC number',
                'Property',
                'Unit',
                'Category',
                'Description',
                'Amount (NGN)',
                'Status',
              ],
              ...filtered.map(csv),
            ]}
          />
        </>
      }
    >
      <Result state={state}>
        <Summary
          items={[
            [
              'Confirmed payments',
              <span>{sum(confirmed)}</span>,
              ReceiptText,
              count(confirmed.length, 'receipt'),
            ],
            [
              'Rent',
              <span>{sum(confirmed.filter((t) => t.type === 'rent'))}</span>,
              CheckCircle2,
              'Confirmed rent',
            ],
            [
              'Service charges',
              <span>{sum(confirmed.filter((t) => t.type === 'service_charge'))}</span>,
              Clock3,
              'Confirmed charges',
            ],
            [
              'Failed or refunded',
              rows.filter((t) => statusGroup(t) === 'unsuccessful').length,
              XCircle,
              'Excluded from totals',
            ],
          ]}
        />
        <section className={r.directory}>
          <div className={r.heading}>
            <h2>
              {copyText('navigation.paymentRecords')} <span>{filtered.length}</span>
            </h2>
            <small>Latest 100 payments</small>
          </div>
          <div className={r.toolbar}>
            <SearchBox
              query={query}
              setQuery={setQuery}
              placeholder="Reference, payer or property"
            />
            <Filter label={copyText('common.category')} value={type} onChange={setType}>
              <option value="">{copyText('common.allCategories')}</option>
              {['rent', 'service_charge', 'caution', 'sale', 'short_let', 'subscription'].map(
                (v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ),
              )}
            </Filter>
            <Filter label={copyText('common.status')} value={status} onChange={setStatus}>
              <option value="">{copyText('common.allStatuses')}</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">{copyText('common.pending')}</option>
              <option value="unsuccessful">Failed or refunded</option>
            </Filter>
          </div>
          <Ledger
            columns={['Reference', 'Payer', 'Status', 'Amount', 'Actions']}
            rows={filtered.map((t) => ({
              id: t.id,
              cells: [
                <>
                  <strong>{t.reference || t.id}</strong>
                  <small>
                    {date(t.createdAt)} · {label(t.type)}
                  </small>
                </>,
                <>
                  {t.payer?.fullName || '—'}
                  <small>{t.listing?.title}</small>
                </>,
                <PaymentStatus value={t.status} />,
                <strong>{money(t.amount / 100)}</strong>,
                <div>
                  <button className={s.link} onClick={() => setModal(t)}>
                    {copyText('common.view')}
                  </button>
                  {isConfirmedPayment(t.status) && <ReceiptDownload row={t} />}
                </div>,
              ],
            }))}
            empty={
              query || type || status ? (
                <NoMatches
                  reset={() => {
                    setQuery('');
                    setType('');
                    setStatus('');
                  }}
                />
              ) : (
                <Blank
                  icon={ReceiptText}
                  title="No receipts yet"
                  detail="When a payment is confirmed, you can download its receipt here."
                />
              )
            }
          />
        </section>
      </Result>
      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent className={s.popup + ' ' + f.dialog}>
          <DialogHeader>
            <DialogTitle>
              {modal && isConfirmedPayment(modal.status) ? copyText('sections.paymentReceipt') : 'Payment details'}
            </DialogTitle>
            <DialogDescription>{modal?.reference || modal?.id}</DialogDescription>
          </DialogHeader>
          {modal && (
            <>
              <Facts
                items={[
                  ['Payer', modal.payer?.fullName],
                  ['Property', modal.listing?.title],
                  ['Date', date(modal.createdAt)],
                  ['Description', modal.description || label(modal.type)],
                  ['Amount', money(modal.amount / 100)],
                  ['Status', label(modal.status)],
                ]}
              />
              <div className={s.actions}>
                <button className={s.btn} onClick={() => window.print()}>
                  <Printer size={16} />
                  {copyText('workflow.print')}
                </button>
                {isConfirmedPayment(modal.status) && <ReceiptDownload row={modal} />}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Finance>
  );
}
