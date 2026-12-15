'use client';

import { useTranslations } from 'next-intl';
import { money } from './model';

import { useState } from 'react';
import { Download, Wallet, Clock3, ArrowUpRight, FileText } from 'lucide-react';
import { localDay } from '@/lib/tenant-payments';
import { SearchBox } from '../_portfolio/Workspace';
import { date, label, count } from '../_portfolio/model';
import { Blank, Export } from '../_rental/Shared';
import { Ledger, NoMatches, PaymentStatus, Result, Summary, useRecords, s, r, f } from './Finance';
import type { WalletEntry } from './Wallet';

type Range = { from: string; to: string };
export function ReportDownload({
  type = 'pl',
  format = 'pdf',
  range,
  title,
  secondary = false,
}: {
  type?: string;
  format?: string;
  range: Range;
  title: string;
  secondary?: boolean;
}) {
  const copyText = useTranslations();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const params = new URLSearchParams({ type, format, ...range });
      const res = await fetch('/api/reports/export?' + params, { cache: 'no-store' });
      if (!res.ok || !res.headers.get('content-type')?.includes(format)) throw Error();
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = type + '-' + range.from + '-to-' + range.to + '.' + format;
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
      <button className={secondary ? s.btn : s.primary} disabled={busy} onClick={download}>
        <Download size={16} />
        {busy ? copyText('common.preparing') : title}
      </button>
      {error && (
        <span role="alert" className={f.error}>
          Could not download this report. Try again.
        </span>
      )}
    </>
  );
}

const csv = (t: WalletEntry) => [
  t.providerRef || t.reference || t.id,
  t.description,
  t.type,
  date(t.createdAt),
  t.status,
  t.amount,
];
const headers = ['Reference', 'Description', 'Type', 'Date', 'Status', 'Amount (NGN)'];
export function WalletLedger({
  range,
  summary = false,
  filters,
}: {
  range: Range;
  summary?: boolean;
  filters?: React.ReactNode;
}) {
  const state = useRecords<WalletEntry[]>(
    '/api/wallet/transactions?limit=100',
    [],
    'Could not load wallet entries.',
  );
  const [query, setQuery] = useState('');
  const items = state.data.filter((t) => {
    const day = localDay(t.createdAt);
    return day >= range.from && day <= range.to;
  });
  const rows = items.filter((t) =>
    csv(t).join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  const pending = items.filter((t) => t.status === 'pending');
  const complete = items.filter((t) => ['success', 'completed', 'released'].includes(t.status));
  const sum = (list: WalletEntry[]) => money(list.reduce((a, t) => a + Number(t.amount), 0));
  return (
    <Result state={state}>
      {summary && (
        <Summary
          items={[
            ['Wallet entries', items.length, FileText, 'In this period'],
            ['Completed', complete.length, Wallet, 'Settled entries'],
            [
              'Withdrawals',
              <span>{sum(complete.filter((t) => t.type === 'withdrawal'))}</span>,
              ArrowUpRight,
              'Completed payouts',
            ],
            ['Pending', pending.length, Clock3, sum(pending) + ' pending'],
          ]}
        />
      )}
      <section className={r.directory}>
        <div className={r.heading}>
          <h2>
            Wallet activity <span>{rows.length}</span>
          </h2>
          <Export
            rows={[headers, ...rows.map(csv)]}
            name={'wallet-' + range.from + '-to-' + range.to}
          />
        </div>
        <div className={r.toolbar}>
          <SearchBox query={query} setQuery={setQuery} placeholder="Search wallet entries" />
          {filters}
        </div>
        <Ledger
          columns={['Entry', 'Date', 'Status', 'Amount', 'Actions']}
          rows={rows.map((t) => ({
            id: t.id,
            cells: [
              <>
                <strong>{t.description || label(t.type)}</strong>
                <small>{t.providerRef || t.reference || t.id}</small>
              </>,
              date(t.createdAt),
              <PaymentStatus value={t.status} />,
              <strong>{money(Number(t.amount))}</strong>,
              <Export title="CSV" name={'entry-' + t.id} rows={[headers, csv(t)]} />,
            ],
          }))}
          empty={
            query ? (
              <NoMatches reset={() => setQuery('')} />
            ) : (
              <Blank
                icon={Wallet}
                title="No wallet activity in this period"
                detail="Deposits and withdrawals will appear here. You can also choose another period."
              />
            )
          }
        />
        <p className={r.notice}>
          {date(range.from)} – {date(range.to)} · Based on the latest{' '}
          {count(state.data.length, 'wallet entry', 'wallet entries')}
        </p>
      </section>
    </Result>
  );
}
