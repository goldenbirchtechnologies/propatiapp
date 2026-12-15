'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, CheckCircle2, ChevronDown, CircleAlert,
  Clock3, Eye, EyeOff, Landmark, LockKeyhole, RefreshCw, X,
} from 'lucide-react';
import PaystackDedicatedAccountCard from '@/components/payments/PaystackDedicatedAccountCard';
import { canCheckStatus, formatMoney, type WalletResult } from '@/lib/tenant-wallet';
import type { TenantWalletData } from '@/lib/tenant-wallet-data';
import WalletActivity from './WalletActivity';
import WalletActions, { walletRequest } from './WalletActions';
import styles from './wallet.module.css';

function BalanceLines() {
  return (
    <svg className={styles.lines} viewBox="0 0 660 265" preserveAspectRatio="none" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth=".8">
        {Array.from({ length: 55 }, (_, i) => (
          <path key={i} d={`M ${75 + 7 * i} 290 C ${420 + 4 * i} ${280 - i * 2.5}, ${425 - i * 1.2} ${-22 + i * 5}, 690 ${-25 + i * 3.5}`} />
        ))}
      </g>
    </svg>
  );
}

function Overview({ data, onComplete }: { data: TenantWalletData; onComplete: (result: WalletResult) => void }) {
  const copyText = useTranslations();

  const [hidden, setHidden] = useState(false);
  const [recent, setRecent] = useState(false);
  const { summary } = data;
  const totals = recent ? data.month : summary;
  const money = (value: number) => hidden ? '••••••' : formatMoney(value, summary.currency);
  const metrics = [
    { title: 'Money in', amount: totals.incoming, icon: ArrowDownLeft, tone: styles.incoming },
    { title: 'Money out', amount: totals.outgoing, icon: ArrowUpRight, tone: styles.outgoing },
    { title: 'Pending deposits', amount: totals.pendingDeposits, icon: Clock3, tone: styles.pending },
  ];
  return (
    <>
      <div className={styles.overview}>
        <section className={styles.balance} aria-label={copyText('workflow.wallet')}>
          <BalanceLines />
          <div className={styles.balanceTop}>
            <h2>{copyText('workflow.available')}</h2>
            <button
              type="button"
              className={styles.eye}
              aria-label={hidden ? 'Show balances' : 'Hide balances'}
              onClick={() => setHidden(!hidden)}
            >
              {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
            <span className={styles.currency}>
              {summary.currency === 'NGN' && <span className={styles.flag} aria-hidden />}
              {summary.currency}
            </span>
          </div>
          <strong className={styles.amount} data-long={money(summary.available).length > 14}>
            {money(summary.available)}
          </strong>
          <p className={styles.hold}><LockKeyhole size={14} /> On hold <strong>{money(summary.reserved)}</strong></p>
          <WalletActions summary={summary} onComplete={onComplete} />
        </section>

        <section className={styles.summary} aria-labelledby="wallet-summary">
          <div className={styles.sectionHeading}>
            <h2 id="wallet-summary">Wallet summary</h2>
            <label className={styles.period}>
              <select aria-label="Summary period" value={recent ? 'month' : 'all'}
                onChange={event => setRecent(event.target.value === 'month')}>
                <option value="all">All time</option>
                <option value="month">{copyText('workspace.thisMonth')}</option>
              </select>
              <ChevronDown size={15} aria-hidden />
            </label>
          </div>
          <dl>
            {metrics.map(({ title, amount, icon: Icon, tone }) => (
              <div className={styles.metric} key={title}>
                <dt><span className={tone}><Icon size={18} /></span>{title}</dt>
                <dd>{money(amount)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      {(summary.locked || summary.currency !== 'NGN') && (
        <p className={styles.notice} role="status">
          {summary.locked ? 'This wallet is locked. Deposits and withdrawals are unavailable.' : 'Deposits and withdrawals are available for NGN wallets only.'}
          <Link href="/support">{copyText('common.contactSupport')}</Link>
        </p>
      )}
    </>
  );
}

type Notice = { text: string; error?: boolean };

export default function TenantWalletClient({ data }: { data: TenantWalletData | null }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [checking, setChecking] = useState(false);
  const handled = useRef('');
  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);
  const complete = useCallback((result: WalletResult) => {
    const deposit = result.reference.startsWith('wdep-');
    const type = deposit ? 'Deposit' : 'Withdrawal';
    const text = {
      success: deposit ? 'Deposit confirmed. Your wallet has been credited.' : 'Withdrawal confirmed.',
      pending: deposit ? 'Deposit awaiting confirmation. Check its status in transaction history before paying again.'
        : 'Withdrawal submitted. The funds are on hold until Paystack confirms the transfer.',
      failed: deposit ? 'Deposit unsuccessful. No funds were added.' : 'Withdrawal failed. The hold has been released.',
      reversed: type + ' reversed. Check your wallet balance.',
    };
    setNotice({ text: text[result.status], error: result.status === 'failed' });
    refresh();
  }, [refresh]);

  const check = useCallback(async (reference: string) => {
    setChecking(true);
    try {
      const result = reference.startsWith('wdep-')
        ? await walletRequest<WalletResult>('/api/wallet/deposit/verify?reference=' + encodeURIComponent(reference))
        : await walletRequest<WalletResult>('/api/wallet/tenant/withdraw', { action: 'check', reference });
      complete(result);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Check your wallet activity before trying again.', error: true });
    } finally {
      setChecking(false);
    }
  }, [complete]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const ref = url.searchParams.get('reference') || url.searchParams.get('trxref');
    if (!ref || !canCheckStatus(ref) || !ref.startsWith('wdep-') || handled.current === ref) return;
    handled.current = ref;
    url.searchParams.delete('reference');
    url.searchParams.delete('trxref');
    window.history.replaceState(window.history.state, '', url);
    void check(ref);
  }, [check]);

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <h1>{copyText('navigation.wallet')}</h1>
        <Link href="/dashboard/tenant/payments" className={styles.secondary}>
          <Landmark size={17} /> {copyText('navigation.rentAndPayments')} <ArrowUpRight size={16} />
        </Link>
      </header>
      {checking ? <p className={styles.notice} role="status">Checking with Paystack…</p> : notice && (
        <div className={styles.notice} data-error={notice.error} role="status">
          {notice.error ? <CircleAlert size={18} /> : <CheckCircle2 size={18} />}
          {notice.text}
          <button type="button" onClick={() => setNotice(null)} aria-label={copyText('workspace.dismissMessage')}><X size={17} /></button>
        </div>
      )}
      {data ? (
        <>
          <Overview data={data} onComplete={complete} />
          <WalletActivity initial={data.activity} onRefresh={refresh} refreshing={refreshing || checking} onCheck={check} />
          <PaystackDedicatedAccountCard />
        </>
      ) : (
        <section className={styles.empty} role="alert">
          <CircleAlert size={28} />
          <h2>We couldn’t load your wallet</h2>
          <p>{copyText('discovery.checkYourConnectionAndTryAgain')}</p>
          <button type="button" className={styles.secondary} disabled={refreshing} onClick={refresh}>
            <RefreshCw size={16} /> {refreshing ? 'Retrying…' : copyText('common.tryAgain')}
          </button>
        </section>
      )}
    </div>
  );
}
