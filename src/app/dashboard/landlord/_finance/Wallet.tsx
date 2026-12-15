'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ArrowUpRight, Landmark, Wallet } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatNairaFull } from '@/lib/utils';
import { toast } from 'sonner';
import { Engraving, f, s, Result, useRecords } from './Finance';

export type WalletEntry = {
  id: string;
  type: string;
  status: string;
  amount: number | string;
  description?: string;
  providerRef?: string;
  reference?: string;
  createdAt: string;
};
type Bank = {
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  recipientCode: string | null;
};
type Account = {
  availableBalance: number;
  pendingClearing: number;
  isLocked: boolean;
  bankAccount: Bank | null;
};
export type Payment = {
  id: string;
  date: string;
  reference: string;
  listing: string;
  type: string;
  status: string;
  amount: number;
};
export type Overview = {
  metrics: { totalIncome: number; pendingCount: number };
  wallet: Account;
  filters: { properties: { id: string; title: string }[] };
  transactions: Payment[];
};
export const overviewUrl = '/api/dashboard/landlord/financials/overview';
export function useOverview() {
  return useRecords<Overview | null>(overviewUrl, null, 'Could not load your financial overview.');
}

const minimum = 500;
function BankPicker({ value, choose }: { value: string; choose: (value: string) => void }) {
  const copyText = useTranslations();

  const banks = useRecords<{ name: string; code: string }[]>(
    '/api/paystack/banks',
    [],
    'Could not load banks.',
  );
  return (
    <Result state={banks}>
      <label>
        {copyText('common.bank')}
        <select required value={value} onChange={(e) => choose(e.target.value)}>
          <option value="">Select bank</option>
          {banks.data.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
    </Result>
  );
}

export function WalletPanel({ wallet, reload }: { wallet: Account; reload: () => void }) {
  const copyText = useTranslations();

  const [mode, setMode] = useState<'bank' | 'withdraw' | null>(null);
  const [bankCode, setCode] = useState('');
  const [accountNumber, setNumber] = useState('');
  const [verified, setVerified] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const account = wallet.bankAccount;
  const ready = !!account?.recipientCode;
  const canWithdraw = ready && !wallet.isLocked && wallet.availableBalance >= minimum;
  const destination = [
    account?.bankName,
    account?.accountNumber && '•••• ' + account.accountNumber.slice(-4),
  ]
    .filter(Boolean)
    .join(' · ');
  function toggle(next: typeof mode) {
    if (busy) return;
    setMode(next);
    setVerified('');
    setCode('');
    setNumber('');
    setError('');
  }
  async function submit(form: FormData) {
    if (busy || !mode || (mode === 'bank' && !bankCode)) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'bank' && !verified) {
        const res = await fetch(
          '/api/paystack/resolve-account?' + new URLSearchParams({ bankCode, accountNumber }),
          { cache: 'no-store' },
        );
        const json = await res.json();
        if (!res.ok || !json.status || !json.data?.account_name)
          throw Error('Could not verify this account. Check the bank and account number.');
        setVerified(json.data.account_name);
        return;
      }
      const amount = Number(form.get('amount'));
      if (
        mode === 'withdraw' &&
        (!canWithdraw ||
          !Number.isFinite(amount) ||
          amount < minimum ||
          amount > wallet.availableBalance)
      )
        throw Error('Check the withdrawal amount and your available balance.');
      const res = await fetch(mode === 'bank' ? '/api/user/bank' : '/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'bank' ? { accountNumber, bankCode } : { amount, reason: form.get('reason') },
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw Error(json.error || 'Request failed. Please try again.');
      toast.success(mode === 'bank' ? 'Payout bank saved' : 'Withdrawal requested');
      setMode(null);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={f.hero}>
      <Engraving />
      <div className={f.heroTitle}>
        <Wallet size={19} />
        {copyText('workflow.available')}
      </div>
      <strong className={f.balance}>{formatNairaFull(wallet.availableBalance)}</strong>
      <small>
        {wallet.isLocked
          ? 'Your wallet is locked. Withdrawals are paused.'
          : ready
            ? [destination, 'Minimum withdrawal ₦500'].filter(Boolean).join(' · ')
            : 'Add a payout bank to withdraw your balance.'}
      </small>
      <div className={s.actions}>
        <button
          className={s.btn + ' ' + (ready ? f.glass : f.light)}
          onClick={() => toggle('bank')}
        >
          <Landmark size={16} />
          {ready ? 'Manage bank' : 'Add bank'}
        </button>
        <button
          className={s.btn + ' ' + (ready ? f.light : f.glass)}
          disabled={!canWithdraw}
          onClick={() => toggle('withdraw')}
        >
          <ArrowUpRight size={16} />
          {copyText('workspace.withdraw')}
        </button>
      </div>
      <Dialog
        open={!!mode}
        onOpenChange={(open) => {
          if (!open) toggle(null);
        }}
      >
        <DialogContent className={s.popup + ' ' + f.dialog} showCloseButton={!busy}>
          <DialogHeader>
            <DialogTitle>{mode === 'bank' ? 'Payout bank' : copyText('workspace.withdrawFunds')}</DialogTitle>
            <DialogDescription>
              {mode === 'bank'
                ? 'Verify the account name before saving your bank details.'
                : 'Transfer to ' + account?.accountName + ' · ' + destination}
            </DialogDescription>
          </DialogHeader>
          <form
            className={f.form}
            onSubmit={(e) => {
              e.preventDefault();
              void submit(new FormData(e.currentTarget));
            }}
          >
            {mode === 'bank' ? (
              <fieldset className={f.form} disabled={busy}>
                <BankPicker
                  value={bankCode}
                  choose={(v) => {
                    setCode(v);
                    setVerified('');
                  }}
                />
                <label>
                  {copyText('common.accountNumber')}
                  <input
                    type="text"
                    required
                    pattern="[0-9]{10}"
                    maxLength={10}
                    inputMode="numeric"
                    value={accountNumber}
                    onChange={(e) => {
                      setNumber(e.target.value.replace(/\D/g, ''));
                      setVerified('');
                    }}
                  />
                </label>
                {verified && <strong role="status">{verified}</strong>}
              </fieldset>
            ) : (
              <>
                <label>
                  {copyText('workspace.amountNaira')}
                  <input
                    name="amount"
                    type="number"
                    required
                    min={minimum}
                    max={wallet.availableBalance}
                    step="0.01"
                  />
                </label>
                <p>Minimum ₦500 · Available {formatNairaFull(wallet.availableBalance)}</p>
                <label>
                  {copyText('discovery.reason')}
                  <input name="reason" type="text" defaultValue="Wallet withdrawal" />
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button className={s.primary} disabled={busy || (mode === 'bank' && !bankCode)}>
              {busy
                ? 'Please wait…'
                : mode === 'bank'
                  ? verified
                    ? 'Save bank'
                    : 'Verify account'
                  : copyText('workspace.confirmWithdrawal')}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
