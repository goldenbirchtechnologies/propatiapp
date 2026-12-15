'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ChartColumn,
  Clock3,
  Landmark,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { currentMonth } from '@/lib/tenant-payments';
import { useAccountSettings } from '@/hooks/useAccountSettings';
import { PageHead, Panel, s } from '../_portfolio/Workspace';
import { count, money, percent, root } from '../_portfolio/model';
import { Filter, Unavailable } from '../_rental/Shared';
import r from '../_rental/rental.module.css';
import { PaymentExport, PaymentList, paymentTotal } from '../_rental/PaymentList';
import type { Payments } from '../_rental/payments';

function Settlement() {
  const copyText = useTranslations();

  const { data, isPending } = useAccountSettings();
  const account = data?.settlement?.settlement;
  const verified = account?.state === 'verified';
  const missing = account?.state === 'missing';
  return (
    <Panel title={copyText('workspace.payoutAccount')} icon={Landmark} className={r.settlement}>
      {isPending ? (
        <div aria-label="Loading payout account" className={r.skeleton} />
      ) : (
        <div>
          <strong>
            {!account
              ? 'Account unavailable'
              : missing
                ? 'Set up your payouts'
                : verified
                  ? 'Account verified'
                  : 'Verification in progress'}
          </strong>
          <p>
            {!account
              ? 'Check your account details in your profile.'
              : missing
                ? 'Link a bank account to receive your rent after it clears.'
                : [account.bankName, account.accountNumberMasked].filter(Boolean).join(' · ')}
          </p>
        </div>
      )}
      <Link className={s.primary} href={missing ? root + '?onboarding=1' : root + '/profile'}>
        {missing ? 'Set up payouts' : copyText('navigation.viewProfile')}
        <ArrowUpRight size={16} />
      </Link>
    </Panel>
  );
}

function Elevation() {
  return (
    <svg
      className={r.elevation}
      viewBox="0 0 300 160"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden
    >
      <circle cx="195" cy="75" r="59" fill="currentColor" opacity=".12" />
      <path
        d="M29 145H70V109H92V86H124M232 101H267V78H284V102H310M130 9V168M198 1V165M268 19V168"
        opacity=".38"
      />
      <path
        d="M87 164V63L197 25L263 51V165M197 25V164M100 163V68L186 41V164M216 164V44L251 57V164"
        fill="#075443"
      />
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          d={`M87 ${71 + i * 17}L197 ${36 + i * 21}L263 ${62 + i * 18}v6L197 ${42 + i * 21}L87 ${77 + i * 17}Z`}
          fill="#136450"
        />
      ))}
      {[112, 128, 144, 160, 176, 229, 241].map((x) => (
        <path
          key={x}
          d={`M${x} ${x < 197 ? 69 - (x - 100) * 0.31 : 45 + (x - 216) * 0.38}V160`}
          opacity=".55"
        />
      ))}
      <path d="M51 72q12-1 18 7 3-10 16-13m-65 26q7-1 13 4 1-6 9-8" />
    </svg>
  );
}

export default function LandlordRentsClient({ payments }: { payments: Payments }) {
  const copyText = useTranslations();

  const [period, setPeriod] = useState('6');
  const [year, month] = currentMonth().split('-').map(Number);
  const months = Array.from({ length: Number(period) }, (_, i) => {
    const start = new Date(Date.UTC(year, month - Number(period) + i, 1));
    return {
      key: start.toISOString().slice(0, 7),
      name: start.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }),
    };
  });
  const rows = (payments ?? []).filter(
    (row) =>
      row.type === 'rent' &&
      row.date >= months[0].key &&
      row.date.slice(0, 7) <= months[months.length - 1].key,
  );
  const released = paymentTotal(rows, 'released');
  const escrow = paymentTotal(rows, 'in_escrow');
  const pending = paymentTotal(rows, 'pending');
  const total = released + escrow + pending;
  const buckets = months.map((m) => ({
    ...m,
    amount: paymentTotal(
      rows.filter((row) => row.date.startsWith(m.key)),
      'released',
    ),
  }));
  const peak = Math.max(...buckets.map((m) => m.amount));
  return (
    <div className={`${s.workspace} ${r.workspace}`}>
      <PageHead
        title={copyText('sections.rentalOverview')}
        description="Track rent, pending payments and payouts across your properties."
        actions={
          <>
            <Filter label={copyText('workflow.period')} value={period} onChange={setPeriod}>
              {[3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  Last {n} months
                </option>
              ))}
            </Filter>
            <PaymentExport rows={rows} />
          </>
        }
      />
      {payments === null ? (
        <Unavailable />
      ) : (
        <section className={r.summary} aria-label="Rent summary">
          <div className={r.feature}>
            <Elevation />
            <div>
              <Wallet size={18} />
              Rent released
            </div>
            <strong>{money(released)}</strong>
            <p>{total ? percent(released, total) + ' of recorded rent' : 'No rent released yet'}</p>
          </div>
          <div className={s.panel}>
            <div>
              <ShieldCheck size={18} />
              {copyText('operations.inEscrow')}
            </div>
            <strong>{money(escrow)}</strong>
            <p>Awaiting release</p>
          </div>
          <div className={s.panel}>
            <div>
              <Clock3 size={18} />
              Pending rent
            </div>
            <strong>{money(pending)}</strong>
            <p>
              {count(rows.filter((row) => row.status === 'pending').length, 'payment')} outstanding
            </p>
          </div>
        </section>
      )}
      <div className={r.split}>
        <Panel
          title="Monthly rent"
          icon={ChartColumn}
          action={<span className={r.legend}>{copyText('common.released')}</span>}
        >
          <div className={r.chart}>
            {buckets.map((m) => (
              <div
                key={m.key}
                title={m.name + ' · ' + money(m.amount)}
                aria-label={m.name + ' ' + money(m.amount)}
              >
                {m.amount > 0 && <i style={{ height: (m.amount / peak) * 92 + '%' }} />}
                <span>{m.name}</span>
              </div>
            ))}
            {!peak && (
              <p>{payments ? 'No released rent in this period' : 'Transactions unavailable'}</p>
            )}
          </div>
        </Panel>
        <Settlement />
      </div>
      {payments && (
        <section className={r.directory}>
          <div className={r.heading}>
            <h2>
              <Building2 size={18} />
              Recent rent payments
            </h2>
            <Link href={root + '/rent'} className={s.link}>
              View all payments <ArrowRight size={15} />
            </Link>
          </div>
          <PaymentList rows={rows.slice(0, 6)} />
        </section>
      )}
    </div>
  );
}
