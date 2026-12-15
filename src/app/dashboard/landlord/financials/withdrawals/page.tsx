'use client';

import { useTranslations } from 'next-intl';
import { money } from '../../_finance/model';

import { useState } from 'react';
import { ArrowUpRight, Clock3, Wallet, RefreshCw, Landmark, Banknote } from 'lucide-react';
import { SearchBox } from '../../_portfolio/Workspace';
import { count, date } from '../../_portfolio/model';
import { Blank, Export } from '../../_rental/Shared';
import {
  Finance,
  Ledger,
  NoMatches,
  PaymentStatus,
  Result,
  useRecords,
  f,
  s,
  r,
} from '../../_finance/Finance';
import { useOverview, WalletPanel, type WalletEntry } from '../../_finance/Wallet';

export default function LandlordWithdrawalsPage() {
  const copyText = useTranslations();

  const overview = useOverview();
  const history = useRecords<WalletEntry[]>(
    '/api/wallet/transactions?types=withdrawal&limit=100',
    [],
    'Could not load withdrawals.',
  );
  const [query, setQuery] = useState('');
  function refresh() {
    overview.retry();
    history.retry();
  }
  const rows =
    history.error || history.loading
      ? []
      : history.data.filter((t) =>
          [t.providerRef, t.reference, t.id, t.description, t.status]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        );
  const paid = history.data.filter((t) => t.status === 'success' || t.status === 'completed');
  const wallet = overview.data?.wallet;
  return (
    <Finance
      title={copyText('navigation.withdrawals')}
      description="Manage your payout bank and track transfers from your wallet."
      actions={
        <>
          <button
            className={s.btn}
            onClick={refresh}
            disabled={overview.loading || history.loading}
          >
            <RefreshCw size={15} />
            {copyText('common.refresh')}
          </button>
          <Export
            name="withdrawals"
            rows={[
              ['Reference', 'Date', 'Description', 'Status', 'Amount (NGN)'],
              ...rows.map((t) => [
                t.providerRef || t.reference || t.id,
                date(t.createdAt),
                t.description,
                t.status,
                t.amount,
              ]),
            ]}
          />
        </>
      }
    >
      <Result state={overview}>
        {wallet && (
          <div className={s.pair}>
            <WalletPanel wallet={wallet} reload={refresh} />
            <div className={f.tiles}>
              <div>
                <span className={f.heroTitle}>
                  <Clock3 size={16} />
                  Pending clearing
                </span>
                <strong>{money(wallet.pendingClearing)}</strong>
                <small>Across your wallet</small>
              </div>
              <div>
                <span className={f.heroTitle}>
                  <Landmark size={16} />
                  Payout bank
                </span>
                <strong>{wallet.bankAccount?.bankName || '—'}</strong>
                <small>
                  {wallet.bankAccount?.accountNumber
                    ? '•••• ' + wallet.bankAccount.accountNumber.slice(-4)
                    : 'No account linked'}
                </small>
              </div>
              <div>
                <span className={f.heroTitle}>
                  <Banknote size={16} />
                  {copyText('common.withdrawn')}
                </span>
                <strong>
                  {history.error || history.loading
                    ? '—'
                    : money(paid.reduce((n, t) => n + Number(t.amount), 0))}
                </strong>
                <small>Completed transfers below</small>
              </div>
              <div>
                <span className={f.heroTitle}>
                  <ArrowUpRight size={16} />
                  Transfers
                </span>
                <strong>{history.error || history.loading ? '—' : history.data.length}</strong>
                <small>{count(paid.length, 'completed transfer')}</small>
              </div>
            </div>
          </div>
        )}
      </Result>
      <section className={r.directory}>
        <div className={r.heading}>
          <h2>Withdrawal history</h2>
          <small>Latest 100 withdrawals</small>
        </div>
        <div className={r.toolbar}>
          <SearchBox
            query={query}
            setQuery={setQuery}
            placeholder="Search withdrawals"
          />
        </div>
        <Result state={history}>
          <Ledger
            columns={['Reference', 'Date', 'Status', 'Amount']}
            rows={rows.map((t) => ({
              id: t.id,
              cells: [
                <>
                  <strong>{t.providerRef || t.reference || t.id}</strong>
                  <small>{t.description}</small>
                </>,
                date(t.createdAt),
                <PaymentStatus value={t.status} />,
                <strong>{money(Number(t.amount))}</strong>,
              ],
            }))}
            empty={
              query ? (
                <NoMatches reset={() => setQuery('')} />
              ) : (
                <Blank
                  title="No withdrawals yet"
                  detail="Your first transfer will appear here with its reference and status."
                  icon={Wallet}
                />
              )
            }
          />
        </Result>
      </section>
    </Finance>
  );
}
