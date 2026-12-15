'use client';

import { useTranslations } from 'next-intl';
import { money } from '../_finance/model';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Clock3,
  FileText,
  Hourglass,
  Plus,
  RefreshCw,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import { localDay } from '@/lib/tenant-payments';
import { Empty, Panel, Status } from '../_portfolio/Workspace';
import { root, count, propertyPath, period, label } from '../_portfolio/model';
import { Blank, Export, Filter } from '../_rental/Shared';
import {
  Finance,
  Ledger,
  PaymentStatus,
  Result,
  NoMatches,
  useRecords,
  f,
  s,
  r,
  finance,
} from '../_finance/Finance';
import { WalletPanel, overviewUrl, type Overview } from '../_finance/Wallet';

type Listing = {
  id: string;
  title: string;
  area: string;
  status: string;
  price: string | number;
  pricePeriod: string;
};
type Rent = {
  id: string;
  amount: string | number;
  status: string;
  paidAt?: string;
  dueDate: string;
  agreement?: { listing?: { title: string }; tenant?: { fullName: string } };
};

export default function LandlordFinancialsPage() {
  const copyText = useTranslations();

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [property, setProperty] = useState('');
  const params = new URLSearchParams();
  if (property) params.set('propertyId', property);
  if (from) params.set('from', new Date(from + 'T00:00:00+01:00').toISOString());
  if (to) params.set('to', new Date(to + 'T23:59:59.999+01:00').toISOString());
  const filtered = !!params.size;
  const overview = useRecords<Overview | null>(
    overviewUrl + (filtered ? '?' + params : ''),
    null,
    'Could not load your financial overview.',
  );
  const listings = useRecords<Listing[]>(
    '/api/dashboard/landlord/vacancies',
    [],
    'Could not load listings.',
  );
  const rent = useRecords<Rent[]>(
    '/api/dashboard/landlord/rent',
    [],
    'Could not load rent schedules.',
  );
  const data = overview.data;
  const today = localDay(new Date().toISOString());
  const overdue = rent.data
    .filter(
      (row) =>
        !row.paidAt && row.status !== 'paid' && (row.status === 'overdue' || row.dueDate < today),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const days = (due: string) =>
    Math.max(1, Math.round((Date.parse(today) - Date.parse(due)) / 86400000));
  const active = listings.data.filter((l) => l.status === 'active').length;
  const other = listings.data.filter((l) => l.status !== 'active');
  const transactions = overview.loading || overview.error ? [] : (data?.transactions ?? []);
  const refresh = () => {
    overview.retry();
    rent.retry();
    listings.retry();
  };
  return (
    <Finance
      title="Finance overview"
      description="Track your balance, rental income and outstanding rent."
      actions={
        <>
          <button
            aria-label="Refresh overview"
            title="Refresh overview"
            className={s.iconBtn}
            onClick={refresh}
            disabled={overview.loading}
          >
            <RefreshCw size={16} />
          </button>
          <Link className={s.btn} href={finance + '/reports'}>
            <FileText size={16} />
            {copyText('navigation.reports')}
          </Link>
          <Link className={s.primary} href={finance + '/invoices?new=1'}>
            <Plus size={17} />
            {copyText('workspace.createInvoice')}
          </Link>
        </>
      }
    >
      {data ? (
        <div className={s.pair}>
          <WalletPanel wallet={data.wallet} reload={refresh} />
          <div className={f.tiles}>
            <div>
              <span className={f.heroTitle}>
                <TrendingUp size={16} />
                Total income
              </span>
              <strong>{money(data.metrics.totalIncome)}</strong>
              <small>All released payments</small>
            </div>
            <div>
              <span className={f.heroTitle}>
                <Hourglass size={16} />
                Pending clearing
              </span>
              <strong>{money(data.wallet.pendingClearing)}</strong>
              <small>Wallet transactions</small>
            </div>
            <div>
              <span className={f.heroTitle}>
                <Clock3 size={16} />
                Overdue rent
              </span>
              <strong>
                {rent.error || rent.loading
                  ? '—'
                  : money(overdue.reduce((n, t) => n + Number(t.amount), 0))}
              </strong>
              <Link className={s.link} href={finance + '/overdue'}>
                View arrears <ArrowRight size={14} />
              </Link>
            </div>
            <div>
              <span className={f.heroTitle}>
                <ReceiptText size={16} />
                Pending payments
              </span>
              <strong>{data.metrics.pendingCount}</strong>
              <small>Pending or in escrow</small>
            </div>
          </div>
        </div>
      ) : (
        <Result state={overview}>{null}</Result>
      )}
      <div className={s.pair}>
        <Panel
          icon={Clock3}
          title="Overdue rent"
          action={
            <Link className={s.link} href={finance + '/overdue'}>
              All arrears <ArrowRight size={14} />
            </Link>
          }
        >
          <Result state={rent}>
            {overdue.length ? (
              <>
                <small>
                  {count(overdue.length, 'payment')} ·{' '}
                  {overdue.filter((row) => days(row.dueDate) >= 30).length} overdue by 30 days or
                  more
                </small>
                {overdue.map((row) => (
                  <div className={s.row} key={row.id}>
                    <div className={s.grow}>
                      <strong>{row.agreement?.tenant?.fullName || copyText('navigation.tenant')}</strong>
                      <small>{row.agreement?.listing?.title}</small>
                    </div>
                    <Status value="overdue" text={count(days(row.dueDate), 'day')} />
                    <strong>{money(Number(row.amount))}</strong>
                  </div>
                ))}
              </>
            ) : (
              <Empty
                icon={CheckCircle2}
                title="No overdue rent"
                detail="Unpaid rent will appear here after its due date."
              />
            )}
          </Result>
        </Panel>
        <Panel
          title="Listing activity"
          icon={Building2}
          action={
            <Link className={s.link} href={root + '/vacancies'}>
              View vacancies <ArrowRight size={14} />
            </Link>
          }
        >
          <Result state={listings}>
            {listings.data.length ? (
              <>
                <div className={s.inline}>
                  <strong className={s.grow}>{active} active</strong>
                  <small>{other.length} inactive</small>
                </div>
                <div className={f.meter}>
                  <i style={{ width: (100 * active) / listings.data.length + '%' }} />
                </div>
                {other.slice(0, 5).map((item) => (
                  <Link key={item.id} href={propertyPath(item.id)} className={s.row}>
                    <div className={s.grow}>
                      <strong>{item.title}</strong>
                      <small>{[item.area, label(item.status)].filter(Boolean).join(' · ')}</small>
                    </div>
                    <strong>
                      {money(Number(item.price))}
                      {period(item.pricePeriod)}
                    </strong>
                  </Link>
                ))}
              </>
            ) : (
              <Empty
                icon={Building2}
                title={copyText('operations.noListingsYet')}
                action={
                  <Link className={s.link} href={root + '/listing/new'}>
                    Add a listing
                  </Link>
                }
              />
            )}
          </Result>
        </Panel>
      </div>
      {data && (
        <section className={r.directory}>
          <div className={r.heading}>
            <h2>
              {copyText('dashboard.recentPayments')} <span>{transactions.length}</span>
            </h2>
            <div className={s.actions}>
              <Link className={s.btn} href={finance + '/withdrawals'}>
                Payout history
              </Link>
              <Export
                name="payments"
                rows={[
                  ['Reference', 'Date', 'Property', 'Type', 'Amount (NGN)', 'Status'],
                  ...transactions.map((t) => [
                    t.reference,
                    t.date,
                    t.listing,
                    t.type,
                    t.amount,
                    t.status,
                  ]),
                ]}
              />
            </div>
          </div>
          <div className={r.toolbar}>
            <Filter label={copyText('common.property')} value={property} onChange={setProperty}>
              <option value="">{copyText('navigation.allProperties')}</option>
              {data.filters.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Filter>
            <div className={f.range}>
              <label>
                {copyText('common.from')}
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                {copyText('common.to')}
                <input
                  type="date"
                  min={from || undefined}
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>
          </div>
          <Result state={overview}>
            <Ledger
              columns={['Reference', 'Property', 'Status', 'Amount']}
              rows={transactions.map((t) => ({
                id: t.id,
                cells: [
                  <>
                    <strong>{t.reference}</strong>
                    <small>
                      {t.date} · {label(t.type)}
                    </small>
                  </>,
                  t.listing,
                  <PaymentStatus value={t.status} />,
                  <strong>{money(t.amount)}</strong>,
                ],
              }))}
              empty={
                filtered ? (
                  <NoMatches
                    reset={() => {
                      setProperty('');
                      setFrom('');
                      setTo('');
                    }}
                  />
                ) : (
                  <Blank
                    icon={Banknote}
                    title={copyText('dashboard.noPaymentsYet')}
                    detail="Your latest payments will appear here once you start collecting rent."
                  />
                )
              }
            />
          </Result>
        </section>
      )}
    </Finance>
  );
}
