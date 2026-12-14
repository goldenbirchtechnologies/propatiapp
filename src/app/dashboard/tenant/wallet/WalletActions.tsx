'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, LockKeyhole, Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  formatMoney, MIN_DEPOSIT, MIN_WITHDRAWAL, parseAmount, type WalletResult, type WalletSummary,
} from '@/lib/tenant-wallet';
import styles from './wallet.module.css';

class RequestError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

export async function walletRequest<T>(url: string, body?: unknown): Promise<T> {
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new RequestError(response.status === 401 ? 'Sign in again to continue.' :
        payload.error || 'This request could not be completed.', payload.code);
    }
    return payload;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError('Connection interrupted. Check your transaction history before trying again.');
  }
}

type Bank = { name: string; code: string };
type Review = { accountName: string; bankName: string };
type Action = 'deposit' | 'withdraw';
type Props = { summary: WalletSummary; onComplete: (result: WalletResult) => void };

function MoneyForm({ action, summary, onComplete, onBusy }: Props & {
  action: Action; onBusy: (value: boolean) => void;
}) {
  const deposit = action === 'deposit';
  const minimum = deposit ? MIN_DEPOSIT : MIN_WITHDRAWAL;
  const [amount, setAmount] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankError, setBankError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (deposit) return;
    let active = true;
    setBankError(false);
    walletRequest<{ data: Bank[] }>('/api/paystack/banks')
      .then(({ data }) => {
        if (!active) return;
        setBanks(data);
        setBankError(!data.length);
      })
      .catch(() => { if (active) setBankError(true); });
    return () => { active = false; };
  }, [deposit, retry]);

  const kobo = parseAmount(amount);
  const available = Math.round(summary.available * 100);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || redirecting) return;
    if (kobo < minimum * 100) {
      setError(new RequestError(`Enter at least ₦${minimum}, with up to two decimal places.`));
      return;
    }
    if (!deposit && kobo > available) {
      setError(new RequestError('Enter an amount within your available balance.'));
      return;
    }
    setError(null);
    setBusy(true);
    onBusy(true);
    try {
      if (deposit) {
        const { authorizationUrl } = await walletRequest<{ authorizationUrl: string }>(
          '/api/wallet/deposit/initiate', { amount }
        );
        setRedirecting(true);
        window.location.assign(authorizationUrl);
        return;
      }
      const response = await walletRequest<Review | WalletResult>('/api/wallet/tenant/withdraw', {
        amount, accountNumber, bankCode, idempotencyKey, confirmed: !!review, accountName: review?.accountName,
      });
      if ('reference' in response) onComplete(response);
      else setReview(response);
    } catch (failure) {
      setError(failure as RequestError);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <DialogHeader>
        <DialogTitle>{deposit ? 'Deposit to wallet' : review ? 'Review withdrawal' : 'Withdraw to bank'}</DialogTitle>
        <DialogDescription>
          {deposit ? 'Choose an amount, then complete your payment on Paystack.'
            : review ? 'Check the amount and destination before confirming.'
            : 'Use a bank account that matches your verified identity.'}
        </DialogDescription>
      </DialogHeader>
      {review ? (
        <dl className={styles.details}>
          <div><dt>Account name</dt><dd>{review.accountName}</dd></div>
          <div><dt>Bank</dt><dd>{review.bankName}</dd></div>
          <div><dt>Account number</dt><dd>{accountNumber}</dd></div>
          <div><dt>Withdrawal</dt><dd>{formatMoney(kobo / 100)}</dd></div>
          <div><dt>Wallet fee</dt><dd>{formatMoney(0)}</dd></div>
          <div><dt>Available after withdrawal</dt><dd>{formatMoney((available - kobo) / 100)}</dd></div>
        </dl>
      ) : (
        <fieldset disabled={busy}>
          <label>
            Amount (NGN)
            <span className={styles.moneyInput}>
              <span aria-hidden>₦</span>
              <input value={amount} onChange={event => setAmount(event.target.value)}
                placeholder="0.00" inputMode="decimal" autoComplete="off" maxLength={15} required />
            </span>
          </label>
          <div className={styles.hint}>
            <span>Minimum ₦{minimum}</span>
            {!deposit && <button type="button" onClick={() => setAmount(summary.available.toFixed(2))}>
              Use all {formatMoney(summary.available)}
            </button>}
          </div>
          {deposit ? (
            <div className={styles.presets}>
              {[1000, 5000, 10000, 50000].map(value => (
                <button key={value} type="button" aria-pressed={kobo === value * 100}
                  onClick={() => setAmount(String(value))}>₦{value.toLocaleString('en-NG')}</button>
              ))}
            </div>
          ) : (
            <>
              <label>Bank
                <select value={bankCode} onChange={event => setBankCode(event.target.value)} required disabled={!banks.length}>
                  <option value="">{banks.length ? 'Choose your bank' : bankError ? 'Banks unavailable' : 'Loading banks…'}</option>
                  {banks.map(bank => <option key={bank.code} value={bank.code}>{bank.name}</option>)}
                </select>
              </label>
              {bankError && <button type="button" className={styles.textButton} onClick={() => setRetry(retry + 1)}>Retry loading banks</button>}
              <label>Account number
                <input value={accountNumber} onChange={event => setAccountNumber(event.target.value.replace(/\D/g, ''))}
                  inputMode="numeric" pattern="[0-9]{10}" autoComplete="off" maxLength={10} placeholder="10-digit account number" required />
              </label>
            </>
          )}
        </fieldset>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error.message}{' '}
          {error.code === 'VERIFY_IDENTITY' && <Link href="/dashboard/tenant/verification">Verify identity</Link>}
        </p>
      )}
      <div className={styles.formActions}>
        {review && <button type="button" disabled={busy} className={styles.secondary}
          onClick={() => { setError(null); setReview(null); }}>Edit</button>}
        <button type="submit" className={styles.primary} disabled={busy || redirecting || (!deposit && !banks.length)}>
          {redirecting ? 'Opening Paystack…' : busy ? 'Please wait…' : deposit ? 'Continue to Paystack' : review ? 'Confirm withdrawal' : 'Review withdrawal'}
          {!busy && !redirecting && <ArrowRight size={16} />}
        </button>
      </div>
      <p className={styles.formNote}>
        <LockKeyhole size={14} />
        {deposit ? 'Your balance updates after Paystack confirms payment.'
          : 'Funds go on hold when you confirm the withdrawal.'}
      </p>
    </form>
  );
}

export default function WalletActions({ summary, onComplete }: Props) {
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const disabled = summary.locked || summary.currency !== 'NGN';
  return (
    <div className={styles.actions}>
      <button type="button" disabled={disabled} onClick={() => setAction('deposit')}><Plus size={18} />Deposit</button>
      <button type="button" disabled={disabled} onClick={() => setAction('withdraw')}><ArrowUpRight size={18} />Withdraw</button>
      <Dialog open={!!action} onOpenChange={open => { if (!open && !busy) setAction(null); }}>
        <DialogContent className={styles.modal} showCloseButton={!busy}>
          {action === 'withdraw' && summary.available < MIN_WITHDRAWAL ? (
            <>
              <DialogHeader>
                <DialogTitle>Withdraw to bank</DialogTitle>
                <DialogDescription>
                  You have {formatMoney(summary.available)} available. The minimum withdrawal is ₦{MIN_WITHDRAWAL}.
                </DialogDescription>
              </DialogHeader>
              <button type="button" className={styles.primary} onClick={() => setAction('deposit')}>Deposit to wallet</button>
            </>
          ) : action && (
            <MoneyForm action={action} summary={summary} onBusy={setBusy}
              onComplete={result => { setAction(null); onComplete(result); }} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
