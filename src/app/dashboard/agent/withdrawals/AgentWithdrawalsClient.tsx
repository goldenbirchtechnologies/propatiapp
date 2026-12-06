'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  ArrowUpFromLine,
  BadgeCheck,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Download,
  Eye,
  Landmark,
  Loader2,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
  TriangleAlert,
  Wallet,
  X,
} from 'lucide-react';
import {
  AGENT_FINANCE_INSET,
  FinanceButton,
  FinanceFilterBar,
  FinanceHeader,
  FinancePage,
  FinanceSearch,
  FinanceSelect,
  FinanceStatus,
  FinanceTableHead,
  FinanceTableRow,
  FinanceTableWrap,
  FinanceTd,
  FinanceTh,
  formatDateTime,
  type FinanceStatusTone,
} from '@/components/financials/agent/AgentFinanceUI';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  AgentPayoutAccount,
  AgentWithdrawalOverview,
  AgentWithdrawalRow,
  WithdrawalListOptions,
  WithdrawalListResult,
} from '@/lib/agent-withdrawals';

type WithdrawalStatus =
  | 'reserved'
  | 'processing'
  | 'success'
  | 'failed'
  | 'reversed';

type Props = {
  overview: AgentWithdrawalOverview;
  initialHistory: WithdrawalListResult;
};

type WithdrawalStep = 'form' | 'confirm' | 'result';

type Bank = {
  code: string;
  name: string;
};

const STATUS_OPTIONS: Array<{
  value: NonNullable<WithdrawalListOptions['status']>;
  label: string;
}> = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Processing' },
  { value: 'success', label: 'Paid' },
  { value: 'failed', label: 'Failed' },
  { value: 'reversed', label: 'Reversed' },
];

const STATUS_META: Record<
  WithdrawalStatus,
  { label: string; tone: FinanceStatusTone; icon: React.ReactNode }
> = {
  reserved: {
    label: 'Reserved',
    tone: 'pending',
    icon: <LockKeyhole className="h-3 w-3" />,
  },
  processing: {
    label: 'Processing',
    tone: 'pending',
    icon: <Clock3 className="h-3 w-3" />,
  },
  success: {
    label: 'Paid',
    tone: 'success',
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  failed: {
    label: 'Failed',
    tone: 'error',
    icon: <TriangleAlert className="h-3 w-3" />,
  },
  reversed: {
    label: 'Reversed',
    tone: 'neutral',
    icon: <RotateCcw className="h-3 w-3" />,
  },
};

function formatMoney(value: number, currency = 'NGN') {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function statusMeta(status: string) {
  return STATUS_META[status as WithdrawalStatus] ?? {
    label: status,
    tone: 'neutral' as const,
    icon: <Clock3 className="h-3 w-3" />,
  };
}

function maskLast4(last4: string) {
  return last4 ? `•••• ${last4}` : 'Not available';
}

export default function AgentWithdrawalsClient({
  overview: initialOverview,
  initialHistory,
}: Props) {
  const [overview, setOverview] =
    useState<AgentWithdrawalOverview>(initialOverview);
  const [history, setHistory] = useState<WithdrawalListResult>(initialHistory);
  const [status, setStatus] = useState<
    NonNullable<WithdrawalListOptions['status']>
  >('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawStep, setWithdrawStep] = useState<WithdrawalStep>('form');
  const [amount, setAmount] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentWithdrawalRow | null>(null);
  const idempotencyKey = useRef<string | null>(null);

  const [bankOpen, setBankOpen] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankSaving, setBankSaving] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<AgentWithdrawalRow | null>(null);
  const [retrying, setRetrying] = useState(false);

  const payoutAccount = overview.payoutAccount;
  const today = new Date().toISOString().slice(0, 10);

  const refresh = useCallback(() => {
    setRefreshVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setHistoryLoading(true);
      setHistoryError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: String(initialHistory.limit || 20),
        status,
      });
      if (search.trim()) params.set('search', search.trim());
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      try {
        const response = await fetch(`/api/agent/withdrawals?${params}`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.success) {
          throw new Error(payload.error || 'Could not load withdrawal history.');
        }
        setOverview(payload.data.overview);
        setHistory(payload.data.history);
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setHistoryError(
            error instanceof Error
              ? error.message
              : 'Could not load withdrawal history.',
          );
        }
      } finally {
        if (!controller.signal.aborted) setHistoryLoading(false);
      }
    }, search.trim() ? 250 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    endDate,
    initialHistory.limit,
    page,
    refreshVersion,
    search,
    startDate,
    status,
  ]);

  useEffect(() => {
    if (!bankOpen || banks.length > 0) return;
    const controller = new AbortController();
    setBanksLoading(true);
    setBankError(null);
    fetch('/api/paystack/banks', { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.success) {
          throw new Error(payload.error || 'Could not load the bank list.');
        }
        setBanks(payload.data ?? []);
        if (payoutAccount.bankCode) setBankCode(payoutAccount.bankCode);
        else if (payload.data?.[0]?.code) setBankCode(payload.data[0].code);
      })
      .catch((error) => {
        if ((error as Error).name !== 'AbortError') {
          setBankError(
            error instanceof Error
              ? error.message
              : 'Could not load the bank list.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBanksLoading(false);
      });

    return () => controller.abort();
  }, [bankOpen, banks.length, payoutAccount.bankCode]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const amountNumber = Number(amount.replace(/,/g, ''));
  const feePreview = useMemo(() => {
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      return { fee: 0, net: 0 };
    }
    const amountKobo = Math.round(amountNumber * 100);
    const calculatedFeeKobo =
      Math.round(overview.policy.flatFee * 100) +
      Math.round(amountKobo * overview.policy.feeRate);
    const capKobo = Math.round(overview.policy.feeCap * 100);
    const feeKobo =
      capKobo > 0 ? Math.min(calculatedFeeKobo, capKobo) : calculatedFeeKobo;
    return {
      fee: Math.max(0, feeKobo) / 100,
      net: (amountKobo - Math.max(0, feeKobo)) / 100,
    };
  }, [
    amountNumber,
    overview.policy.feeCap,
    overview.policy.feeRate,
    overview.policy.flatFee,
  ]);

  const amountError = useMemo(() => {
    if (!amount.trim()) return '';
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      return 'Enter a valid amount.';
    }
    if (amountNumber < overview.policy.minimumAmount) {
      return `Minimum withdrawal is ${formatMoney(overview.policy.minimumAmount)}.`;
    }
    if (amountNumber > overview.policy.maximumAmount) {
      return `Maximum single withdrawal is ${formatMoney(overview.policy.maximumAmount)}.`;
    }
    if (amountNumber > overview.availableBalance) {
      return 'This amount is higher than your available balance.';
    }
    if (feePreview.net <= 0) {
      return 'The withdrawal fee leaves no payable amount.';
    }
    return '';
  }, [
    amount,
    amountNumber,
    feePreview.net,
    overview.availableBalance,
    overview.policy.maximumAmount,
    overview.policy.minimumAmount,
  ]);

  const canContinue =
    Boolean(amount) &&
    !amountError &&
    !overview.walletLocked &&
    payoutAccount.verified &&
    overview.availableBalance > 0;

  const openWithdrawals = () => {
    if (!payoutAccount.verified) {
      setActionError(
        'Add and verify your payout bank account before requesting a withdrawal.',
      );
      setBankOpen(true);
      return;
    }
    if (overview.availableBalance < overview.policy.minimumAmount) {
      setActionError(
        `You need at least ${formatMoney(overview.policy.minimumAmount)} available to withdraw.`,
      );
      return;
    }
    setAmount('');
    setConfirmed(false);
    setAttempted(false);
    setDialogError(null);
    setResult(null);
    setWithdrawStep('form');
    idempotencyKey.current = createIdempotencyKey();
    setActionError(null);
    setWithdrawOpen(true);
  };

  const submitWithdrawal = async () => {
    if (!canContinue || !confirmed || !idempotencyKey.current) return;
    setSubmitting(true);
    setAttempted(true);
    setDialogError(null);
    try {
      const response = await fetch('/api/agent/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountNumber,
          idempotencyKey: idempotencyKey.current,
          confirmed: true,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'The withdrawal request failed.');
      }

      setResult(payload.data);
      setWithdrawStep('result');
      setConfirmed(false);
      refresh();
    } catch (error) {
      setDialogError(
        error instanceof Error
          ? error.message
          : 'The withdrawal request could not be completed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitBankAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setBankSaving(true);
    setBankError(null);
    try {
      const response = await fetch('/api/agent/withdrawals/bank-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountNumber, bankCode }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'The bank account could not be verified.');
      }
      setOverview((current) => ({
        ...current,
        payoutAccount: payload.data as AgentPayoutAccount,
      }));
      setBankOpen(false);
      setAccountNumber('');
      setNotice('Payout account verified. Withdrawals will use this destination.');
      refresh();
    } catch (error) {
      setBankError(
        error instanceof Error
          ? error.message
          : 'The bank account could not be verified.',
      );
    } finally {
      setBankSaving(false);
    }
  };

  const openDetails = async (withdrawal: AgentWithdrawalRow) => {
    setDetailOpen(true);
    setDetail(withdrawal);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/agent/withdrawals/${withdrawal.id}`, {
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'Could not load withdrawal details.');
      }
      setDetail(payload.data);
    } catch (error) {
      setDetailError(
        error instanceof Error
          ? error.message
          : 'Could not load withdrawal details.',
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const retryStatus = async () => {
    if (!detail) return;
    setRetrying(true);
    setDetailError(null);
    try {
      const response = await fetch(
        `/api/agent/withdrawals/${detail.id}/retry`,
        { method: 'POST' },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'Could not check the transfer status.');
      }
      setDetail(payload.data);
      setNotice('The latest Paystack transfer status has been applied.');
      refresh();
    } catch (error) {
      setDetailError(
        error instanceof Error
          ? error.message
          : 'Could not check the transfer status.',
      );
    } finally {
      setRetrying(false);
    }
  };

  const clearFilters = () => {
    setStatus('all');
    setSearch('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    status !== 'all' || search || startDate || endDate,
  );
  const noHistoryAtAll =
    history.total === 0 && !hasActiveFilters && !historyLoading;

  return (
    <FinancePage>
      <FinanceHeader
        breadcrumb={['Agent portal', 'Finance', 'Withdrawals']}
        title="Withdrawals"
        description="Move earned commission to your verified bank account and follow every transfer through to settlement."
        actions={
          <>
            <FinanceButton onClick={refresh} disabled={historyLoading}>
              <RefreshCw
                className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`}
              />
              Refresh
            </FinanceButton>
            <FinanceButton variant="primary" onClick={openWithdrawals}>
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              Withdraw funds
            </FinanceButton>
          </>
        }
      />

      {actionError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-start gap-2.5">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{actionError}</p>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-1 hover:bg-amber-500/10"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="flex items-start justify-between gap-4 rounded-xl border border-primary/20 bg-primary/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{notice}</p>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-1 hover:bg-primary/10"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-6">
        <div className="relative overflow-hidden rounded-xl border border-emerald-900/60 bg-[#071b14] p-5 text-white xl:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-100/75">
                Available balance
              </p>
              <p className="mt-3 font-mono text-[2rem] font-bold tracking-[-0.035em] text-[#ffffff]">
                {formatMoney(overview.availableBalance)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-300">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
            <div>
              <p className="text-[11px] text-emerald-100/60">Ledger balance</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#ffffff]">
                {formatMoney(overview.ledgerBalance)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-emerald-100/60">Reserved</p>
              <p className="mt-1 font-mono text-sm font-semibold text-amber-200">
                {formatMoney(overview.reservedBalance)}
              </p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-emerald-100/70">
            <LockKeyhole className="h-3.5 w-3.5" />
            Reserved funds are excluded until a payout reaches a final state.
          </p>
        </div>

        <MetricCard
          label="Total earned"
          value={formatMoney(overview.totalEarned)}
          hint="Commission credits recorded in your ledger"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <MetricCard
          label="Total withdrawn"
          value={formatMoney(overview.totalWithdrawn)}
          hint={`${overview.successfulWithdrawalCount} Paystack-confirmed payout${overview.successfulWithdrawalCount === 1 ? '' : 's'}`}
          icon={<Banknote className="h-4 w-4" />}
        />
        <MetricCard
          label="Pending withdrawals"
          value={formatMoney(overview.pendingWithdrawals)}
          hint={`${overview.pendingWithdrawalCount} awaiting a final transfer state`}
          icon={<Clock3 className="h-4 w-4" />}
          tone="amber"
        />
        <MetricCard
          label="Failed withdrawals"
          value={formatMoney(overview.failedWithdrawals)}
          hint={`${overview.failedWithdrawalCount} rejected or failed transfer${overview.failedWithdrawalCount === 1 ? '' : 's'}`}
          icon={<TriangleAlert className="h-4 w-4" />}
          tone="red"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-200">
                <Landmark className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Verified payout account
                  </h2>
                  <FinanceStatus
                    tone={payoutAccount.verified ? 'success' : 'pending'}
                  >
                    {payoutAccount.verified ? (
                      <BadgeCheck className="h-3 w-3" />
                    ) : (
                      <Clock3 className="h-3 w-3" />
                    )}
                    {payoutAccount.verified ? 'Verified' : 'Action required'}
                  </FinanceStatus>
                </div>
                <p className="mt-2 break-words text-lg font-semibold text-zinc-900 dark:text-white">
                  {payoutAccount.bankName || 'No payout bank linked'}
                </p>
                <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
                  {payoutAccount.accountName || 'Verify an account in your name'}
                </p>
                <p className="mt-2 font-mono text-sm font-semibold tracking-[0.12em] text-zinc-900 dark:text-white">
                  {payoutAccount.accountNumberMasked || '•••• ————'}
                </p>
              </div>
            </div>
            <FinanceButton
              className="shrink-0 whitespace-nowrap"
              onClick={() => {
                setBankError(null);
                setAccountNumber('');
                setBankOpen(true);
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Manage account
            </FinanceButton>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-zinc-200 pt-3 text-[11px] text-zinc-500 dark:border-white/[0.08] dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              Name-matched to your verified identity
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Paystack recipient{' '}
              {payoutAccount.recipientReady ? 'ready' : 'not prepared'}
            </span>
            {payoutAccount.dedicatedAccountLinked ? (
              <span className="inline-flex items-center gap-1.5">
                <Landmark className="h-3.5 w-3.5" />
                Existing DVA association retained
              </span>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-white/[0.08] dark:bg-zinc-900">
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">
            How withdrawals settle
          </p>
          <div className="mt-4 space-y-3">
            <Step
              number="1"
              title="Funds are reserved"
              body="The amount leaves available balance immediately, while still remaining in your wallet ledger."
            />
            <Step
              number="2"
              title="Paystack processes the transfer"
              body="A verified recipient receives the net amount from PropatiBox's Paystack balance."
            />
            <Step
              number="3"
              title="Only confirmation marks it paid"
              body="Webhooks or transfer verification settle the ledger. Failed transfers restore the reservation."
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">
              Payout history
            </h2>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Search, filter and download the audit record for every agent payout.
            </p>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {history.total} withdrawal{history.total === 1 ? '' : 's'}
          </p>
        </div>

        <FinanceFilterBar className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_160px_160px]">
            <FinanceSearch
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search reference, transfer code, bank or last 4 digits"
            />
            <label className="relative">
              <span className="sr-only">Withdrawal status</span>
              <FinanceSelect
                value={status}
                ariaLabel="Filter by withdrawal status"
                onChange={(value) => {
                  setStatus(
                    value as NonNullable<WithdrawalListOptions['status']>,
                  );
                  setPage(1);
                }}
                options={STATUS_OPTIONS}
                className="w-full"
              />
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-600 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-zinc-400">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">Date range</span>
              <span className="xl:hidden">Dates</span>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="w-9 shrink-0">From</span>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || today}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setPage(1);
                  }}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 outline-none focus:ring-2 focus:ring-primary/30 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="w-9 shrink-0">To</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  max={today}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setPage(1);
                  }}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 outline-none focus:ring-2 focus:ring-primary/30 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white"
                />
              </label>
            </div>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 self-start rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white sm:self-auto"
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            ) : null}
          </div>
        </FinanceFilterBar>

        {historyError ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <TriangleAlert className="h-4 w-4" />
              {historyError}
            </span>
            <FinanceButton onClick={refresh}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </FinanceButton>
          </div>
        ) : null}

        <FinanceTableWrap>
          {historyLoading && history.rows.length === 0 ? (
            <div className="space-y-3 p-5" aria-label="Loading withdrawals">
              {[0, 1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="grid animate-pulse grid-cols-[1.2fr_0.8fr_0.8fr_0.8fr_32px] gap-4"
                >
                  <div className="h-5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
                  <div className="h-5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
                  <div className="h-5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
                  <div className="h-5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
                  <div className="h-5 w-5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
                </div>
              ))}
            </div>
          ) : noHistoryAtAll ? (
            <EmptyWithdrawalState onWithdraw={openWithdrawals} />
          ) : history.rows.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-16 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400">
                <Search className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-white">
                No withdrawals match these filters
              </h3>
              <p className="mt-1 max-w-md text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                Try a broader date range, another status or a different reference.
              </p>
              <FinanceButton className="mt-4" onClick={clearFilters}>
                Clear filters
              </FinanceButton>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1120px] text-left text-xs">
                  <FinanceTableHead>
                    <FinanceTh>Reference</FinanceTh>
                    <FinanceTh>Withdrawal date</FinanceTh>
                    <FinanceTh align="right">Amount</FinanceTh>
                    <FinanceTh align="right">Fee</FinanceTh>
                    <FinanceTh align="right">Net amount</FinanceTh>
                    <FinanceTh>Destination</FinanceTh>
                    <FinanceTh>Status</FinanceTh>
                    <FinanceTh align="center">Actions</FinanceTh>
                  </FinanceTableHead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                    {history.rows.map((withdrawal) => {
                      const meta = statusMeta(withdrawal.status);
                      return (
                        <FinanceTableRow key={withdrawal.id}>
                          <FinanceTd>
                            <p className="font-mono font-semibold text-zinc-900 dark:text-white">
                              {withdrawal.reference}
                            </p>
                            {withdrawal.transferCode ? (
                              <p className="mt-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                                {withdrawal.transferCode}
                              </p>
                            ) : null}
                          </FinanceTd>
                          <FinanceTd>
                            <span className="whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                              {formatDateTime(withdrawal.createdAt)}
                            </span>
                          </FinanceTd>
                          <FinanceTd align="right">
                            <span className="whitespace-nowrap font-mono font-semibold text-zinc-900 dark:text-white">
                              {formatMoney(withdrawal.amount, withdrawal.currency)}
                            </span>
                          </FinanceTd>
                          <FinanceTd align="right">
                            <span className="whitespace-nowrap font-mono text-zinc-600 dark:text-zinc-400">
                              {formatMoney(withdrawal.fee, withdrawal.currency)}
                            </span>
                          </FinanceTd>
                          <FinanceTd align="right">
                            <span className="whitespace-nowrap font-mono font-semibold text-primary dark:text-[#4edea3]">
                              {formatMoney(
                                withdrawal.netAmount,
                                withdrawal.currency,
                              )}
                            </span>
                          </FinanceTd>
                          <FinanceTd>
                            <p className="max-w-[180px] truncate font-medium text-zinc-900 dark:text-white">
                              {withdrawal.bankName}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              {maskLast4(withdrawal.accountLast4)}
                            </p>
                          </FinanceTd>
                          <FinanceTd>
                            <FinanceStatus tone={meta.tone}>
                              {meta.icon}
                              {meta.label}
                            </FinanceStatus>
                            {withdrawal.status === 'processing' &&
                            withdrawal.retryable ? (
                              <p className="mt-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                                Status check available
                              </p>
                            ) : null}
                          </FinanceTd>
                          <FinanceTd align="center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void openDetails(withdrawal)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </button>
                              <a
                                href={`/api/agent/withdrawals/${withdrawal.id}/receipt`}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Receipt
                              </a>
                              {(withdrawal.status === 'failed' ||
                                withdrawal.status === 'reversed') && (
                                <button
                                  type="button"
                                  onClick={openWithdrawals}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 dark:text-[#4edea3]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Try again
                                </button>
                              )}
                            </div>
                          </FinanceTd>
                        </FinanceTableRow>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-white/[0.08] dark:bg-zinc-800/50 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Showing{' '}
                  {(history.page - 1) * history.limit + 1}–
                  {Math.min(history.page * history.limit, history.total)} of{' '}
                  {history.total}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={history.page <= 1 || historyLoading}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <span className="min-w-16 text-center text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {history.page} / {history.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      history.page >= history.totalPages || historyLoading
                    }
                    onClick={() =>
                      setPage((current) =>
                        Math.min(history.totalPages, current + 1),
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </FinanceTableWrap>
      </section>

      <div className="flex flex-col gap-2 border-t border-zinc-200 pt-4 text-[11px] leading-5 text-zinc-500 dark:border-white/[0.08] dark:text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Withdrawals use your existing verified recipient. Your dedicated virtual
          account remains a collection destination and is never the transfer source.
        </span>
        <span>
          Minimum {formatMoney(overview.policy.minimumAmount)} · Maximum{' '}
          {formatMoney(overview.policy.maximumAmount)} per request
        </span>
      </div>

      <Dialog
        open={withdrawOpen}
        onOpenChange={(open) => {
          if (!submitting) setWithdrawOpen(open);
        }}
      >
        <DialogContent className="max-w-[34rem]">
          <DialogHeader>
            <DialogTitle>
              {withdrawStep === 'form'
                ? 'Withdraw funds'
                : withdrawStep === 'confirm'
                  ? 'Confirm withdrawal'
                  : result?.status === 'failed'
                    ? 'Withdrawal not completed'
                    : 'Withdrawal submitted'}
            </DialogTitle>
            <DialogDescription>
              {withdrawStep === 'form'
                ? 'Choose the amount to move from your commission balance.'
                : withdrawStep === 'confirm'
                  ? 'Review the destination and final amounts before authorization.'
                  : 'The ledger status below comes from the withdrawal record, not the initial request response.'}
            </DialogDescription>
          </DialogHeader>

          {withdrawStep === 'form' ? (
            <div className="space-y-5">
              <div className={`${AGENT_FINANCE_INSET} p-4`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    Available to withdraw
                  </span>
                  <span className="font-mono text-sm font-bold text-zinc-900 dark:text-white">
                    {formatMoney(overview.availableBalance)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    Limits per request
                  </span>
                  <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                    {formatMoney(overview.policy.minimumAmount)} –{' '}
                    {formatMoney(overview.policy.maximumAmount)}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="withdrawal-amount"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Amount
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-zinc-400">
                    ₦
                  </span>
                  <input
                    id="withdrawal-amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => {
                      const next = event.target.value.replace(/[^\d.]/g, '');
                      setAmount(next);
                    }}
                    placeholder="0.00"
                    autoFocus
                    aria-invalid={Boolean(amountError)}
                    aria-describedby={
                      amountError ? 'withdrawal-amount-error' : undefined
                    }
                    className="h-14 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-4 font-mono text-xl font-semibold text-zinc-900 outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/20 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  {amountError ? (
                    <p
                      id="withdrawal-amount-error"
                      className="text-xs text-red-600 dark:text-red-400"
                    >
                      {amountError}
                    </p>
                  ) : (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Amount is debited from the commission wallet.
                    </span>
                  )}
                  <div className="flex items-center gap-1">
                    {[0.25, 0.5, 1].map((fraction) => (
                      <button
                        key={fraction}
                        type="button"
                        onClick={() => {
                          const maximum = Math.min(
                            overview.availableBalance,
                            overview.policy.maximumAmount,
                          );
                          setAmount(
                            (
                              Math.floor(maximum * fraction * 100) / 100
                            ).toFixed(2),
                          );
                        }}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/[0.06]"
                      >
                        {fraction === 1 ? 'Max' : `${fraction * 100}%`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={`${AGENT_FINANCE_INSET} p-4`}>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                    <Landmark className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                      {payoutAccount.bankName}
                    </p>
                    <p className="truncate text-[11px] text-zinc-600 dark:text-zinc-400">
                      {payoutAccount.accountName} ·{' '}
                      {payoutAccount.accountNumberMasked}
                    </p>
                  </div>
                  <FinanceStatus tone="success">
                    <BadgeCheck className="h-3 w-3" />
                    Verified
                  </FinanceStatus>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-3 text-zinc-600 dark:text-zinc-400">
                  <span>Withdrawal amount</span>
                  <span className="font-mono font-medium text-zinc-900 dark:text-white">
                    {formatMoney(Number.isFinite(amountNumber) ? amountNumber : 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-zinc-600 dark:text-zinc-400">
                  <span>
                    Withdrawal fee (
                    {(overview.policy.feeRate * 100).toLocaleString('en-NG', {
                      maximumFractionDigits: 2,
                    })}
                    %{overview.policy.flatFee > 0 ? ' + flat fee' : ''})
                  </span>
                  <span className="font-mono font-medium text-zinc-900 dark:text-white">
                    {formatMoney(feePreview.fee)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-zinc-200 pt-2 font-semibold text-zinc-900 dark:border-white/[0.08] dark:text-white">
                  <span>Agent receives</span>
                  <span className="font-mono text-primary dark:text-[#4edea3]">
                    {formatMoney(feePreview.net)}
                  </span>
                </div>
              </div>

              {dialogError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  {dialogError}
                </div>
              ) : null}
            </div>
          ) : null}

          {withdrawStep === 'confirm' ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-primary/20 bg-primary/10 p-5 text-center">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Net amount to your bank
                </p>
                <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
                  {formatMoney(feePreview.net)}
                </p>
                <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                  {payoutAccount.bankName} · {payoutAccount.accountNumberMasked}
                </p>
              </div>
              <div className="space-y-2 text-sm">
                <SummaryLine label="Withdrawal amount" value={formatMoney(amountNumber)} />
                <SummaryLine label="Fee" value={formatMoney(feePreview.fee)} />
                <SummaryLine
                  label="Destination account"
                  value={payoutAccount.accountName || 'Verified account'}
                />
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 p-4 dark:border-white/[0.08]">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary/30 dark:border-zinc-600"
                />
                <span className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  I confirm that the bank account is mine, the amount is correct,
                  and PropatiBox may reserve these funds while Paystack processes
                  the transfer.
                </span>
              </label>
              {dialogError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  {dialogError}
                </div>
              ) : null}
            </div>
          ) : null}

          {withdrawStep === 'result' && result ? (
            <div className="space-y-5">
              <div
                className={`rounded-xl border p-5 ${
                  result.status === 'failed'
                    ? 'border-red-500/20 bg-red-500/10'
                    : 'border-primary/20 bg-primary/10'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      result.status === 'failed'
                        ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                        : 'bg-primary/10 text-primary dark:text-[#4edea3]'
                    }`}
                  >
                    {result.status === 'failed' ? (
                      <TriangleAlert className="h-5 w-5" />
                    ) : result.status === 'success' ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Clock3 className="h-5 w-5" />
                    )}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {result.status === 'failed'
                        ? 'The transfer was not completed'
                        : result.status === 'success'
                          ? 'Paystack confirmed the payout'
                          : 'Awaiting Paystack confirmation'}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                      {result.failureReason ||
                        'Your funds are protected in the withdrawal ledger. This page updates only when a conclusive Paystack status is applied.'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <SummaryLine label="Reference" value={result.reference} mono />
                <SummaryLine
                  label="Net amount"
                  value={formatMoney(result.netAmount, result.currency)}
                />
                <SummaryLine
                  label="Status"
                  value={statusMeta(result.status).label}
                />
                {result.transferCode ? (
                  <SummaryLine
                    label="Transfer code"
                    value={result.transferCode}
                    mono
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          <DialogFooter className="sm:justify-between">
            {withdrawStep === 'form' ? (
              <>
                <FinanceButton
                  variant="ghost"
                  onClick={() => setWithdrawOpen(false)}
                >
                  Cancel
                </FinanceButton>
                <FinanceButton
                  variant="primary"
                  disabled={!canContinue}
                  onClick={() => {
                    setDialogError(null);
                    setWithdrawStep('confirm');
                  }}
                >
                  Review withdrawal
                  <ArrowRight className="h-3.5 w-3.5" />
                </FinanceButton>
              </>
            ) : withdrawStep === 'confirm' ? (
              <>
                <FinanceButton
                  variant="ghost"
                  disabled={submitting || attempted}
                  onClick={() => setWithdrawStep('form')}
                >
                  Back
                </FinanceButton>
                <FinanceButton
                  variant="primary"
                  disabled={!confirmed || submitting}
                  onClick={() => void submitWithdrawal()}
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LockKeyhole className="h-3.5 w-3.5" />
                  )}
                  {submitting ? 'Submitting to Paystack…' : 'Confirm withdrawal'}
                </FinanceButton>
              </>
            ) : (
              <>
                {result?.status === 'processing' && result.retryable ? (
                  <FinanceButton
                    onClick={() => {
                      setWithdrawOpen(false);
                      void openDetails(result);
                    }}
                  >
                    Check status
                  </FinanceButton>
                ) : (
                  <FinanceButton
                    variant="ghost"
                    onClick={() => setWithdrawOpen(false)}
                  >
                    Close
                  </FinanceButton>
                )}
                <FinanceButton
                  variant="primary"
                  onClick={() => {
                    setWithdrawOpen(false);
                    refresh();
                  }}
                >
                  Done
                </FinanceButton>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bankOpen} onOpenChange={setBankOpen}>
        <DialogContent className="max-w-[32rem]">
          <DialogHeader>
            <DialogTitle>Manage payout bank account</DialogTitle>
            <DialogDescription>
              Paystack will resolve the NUBAN and PropatiBox will match the
              account name to your verified identity before saving it.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitBankAccount} className="space-y-4">
            <div>
              <label
                htmlFor="payout-bank"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Bank
              </label>
              <select
                id="payout-bank"
                value={bankCode}
                onChange={(event) => setBankCode(event.target.value)}
                disabled={banksLoading || bankSaving}
                className="mt-2 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 outline-none focus:ring-2 focus:ring-primary/30 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white"
              >
                {banksLoading ? <option>Loading banks…</option> : null}
                {!banksLoading && banks.length === 0 ? (
                  <option value="">No bank directory available</option>
                ) : null}
                {banks.map((bank) => (
                  <option key={bank.code} value={bank.code}>
                    {bank.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="payout-account-number"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Account number
              </label>
              <input
                id="payout-account-number"
                inputMode="numeric"
                value={accountNumber}
                onChange={(event) =>
                  setAccountNumber(
                    event.target.value.replace(/\D/g, '').slice(0, 10),
                  )
                }
                placeholder="10-digit NUBAN"
                className="mt-2 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm text-zinc-900 outline-none focus:ring-2 focus:ring-primary/30 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-white"
              />
              <p className="mt-2 text-[11px] leading-5 text-zinc-500 dark:text-zinc-400">
                The account must resolve to your verified name. Previous
                withdrawals keep the destination that was verified when they were
                created.
              </p>
            </div>
            {payoutAccount.dedicatedAccountLinked ? (
              <div className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[11px] leading-5 text-zinc-600 dark:border-white/[0.08] dark:bg-zinc-800/50 dark:text-zinc-400">
                <Landmark className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Your existing Paystack dedicated virtual account association is
                preserved. Updating this destination does not create another
                virtual account.
              </div>
            ) : null}
            {bankError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300"
              >
                {bankError}
              </div>
            ) : null}
            <DialogFooter>
              <FinanceButton
                variant="ghost"
                onClick={() => setBankOpen(false)}
                disabled={bankSaving}
              >
                Cancel
              </FinanceButton>
              <FinanceButton
                variant="primary"
                type="submit"
                disabled={
                  bankSaving ||
                  !bankCode ||
                  accountNumber.length !== 10 ||
                  banksLoading
                }
              >
                {bankSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                {bankSaving ? 'Verifying with Paystack…' : 'Verify and save'}
              </FinanceButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-[35rem]">
          <DialogHeader>
            <DialogTitle>Withdrawal details</DialogTitle>
            <DialogDescription>
              Ledger, provider and audit information for this payout.
            </DialogDescription>
          </DialogHeader>
          {detailLoading && !detail ? (
            <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading withdrawal…
            </div>
          ) : detail ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-white">
                    {detail.reference}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {formatDateTime(detail.createdAt)}
                  </p>
                </div>
                <FinanceStatus tone={statusMeta(detail.status).tone}>
                  {statusMeta(detail.status).icon}
                  {statusMeta(detail.status).label}
                </FinanceStatus>
              </div>
              <div className="rounded-xl border border-zinc-200 divide-y divide-zinc-200 dark:border-white/[0.08] dark:divide-white/[0.08]">
                <DetailRow label="Amount" value={formatMoney(detail.amount)} />
                <DetailRow label="Fee" value={formatMoney(detail.fee)} />
                <DetailRow
                  label="Net transferred"
                  value={formatMoney(detail.netAmount)}
                />
                <DetailRow
                  label="Destination"
                  value={`${detail.bankName} · ${maskLast4(detail.accountLast4)}`}
                />
                <DetailRow
                  label="Paystack transfer"
                  value={detail.transferCode || 'Not issued'}
                  mono={Boolean(detail.transferCode)}
                />
              </div>
              {detail.failureReason ? (
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-5 text-amber-800 dark:text-amber-300">
                  {detail.failureReason}
                </div>
              ) : null}
              <div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Activity
                </p>
                <div className="mt-3 space-y-3">
                  {(detail.events ?? []).length > 0 ? (
                    detail.events?.map((event) => (
                      <div
                        key={event.id}
                        className="flex items-start gap-3 text-xs"
                      >
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        <div>
                          <p className="font-medium capitalize text-zinc-800 dark:text-zinc-200">
                            {event.eventType.replace(/[._]/g, ' ')}
                          </p>
                          <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">
                            {event.status} · {formatDateTime(event.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      No provider activity has been recorded yet.
                    </p>
                  )}
                </div>
              </div>
              {detailError ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {detailError}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-zinc-600 dark:text-zinc-400">
              {detailError || 'Withdrawal details are unavailable.'}
            </div>
          )}
          <DialogFooter className="sm:justify-between">
            {detail &&
            (detail.status === 'processing' || detail.status === 'reserved') ? (
              <FinanceButton
                onClick={() => void retryStatus()}
                disabled={retrying}
              >
                {retrying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Check Paystack status
              </FinanceButton>
            ) : (
              <span />
            )}
            {detail ? (
              <a
                href={`/api/agent/withdrawals/${detail.id}/receipt`}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
              >
                <Download className="h-3.5 w-3.5" />
                Download receipt
              </a>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FinancePage>
  );
}

function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone?: 'neutral' | 'amber' | 'red';
}) {
  const iconTone =
    tone === 'amber'
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
      : tone === 'red'
        ? 'bg-red-500/10 text-red-600 dark:text-red-400'
        : 'bg-zinc-100 text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400';

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {label}
        </p>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconTone}`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-3 font-mono text-lg font-bold tracking-tight text-zinc-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">
        {hint}
      </p>
    </div>
  );
}

function Step({
  number,
  title,
  body,
}: {
  number: string;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 font-mono text-[10px] font-bold text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300">
        {number}
      </span>
      <div>
        <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
          {title}
        </p>
        <p className="mt-0.5 text-[11px] leading-5 text-zinc-500 dark:text-zinc-400">
          {body}
        </p>
      </div>
    </div>
  );
}

function EmptyWithdrawalState({ onWithdraw }: { onWithdraw: () => void }) {
  return (
    <div className="flex flex-col items-center px-5 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary dark:text-[#4edea3]">
        <CircleDollarSign className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-zinc-900 dark:text-white">
        Your first payout starts here
      </h3>
      <p className="mt-2 max-w-lg text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        Earned commission becomes available in this wallet after it is released to
        your ledger. Withdrawals are reserved immediately, sent to your verified
        bank through Paystack, and marked paid only after provider confirmation.
      </p>
      <div className="mt-5 grid w-full max-w-lg gap-2 text-left sm:grid-cols-3">
        {[
          ['1', 'Choose amount'],
          ['2', 'Confirm destination'],
          ['3', 'Track settlement'],
        ].map(([number, label]) => (
          <div
            key={number}
            className="flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-700 dark:bg-white/[0.04] dark:text-zinc-300"
          >
            <span className="font-mono text-[10px] text-primary dark:text-[#4edea3]">
              {number}
            </span>
            {label}
          </div>
        ))}
      </div>
      <FinanceButton variant="primary" className="mt-5" onClick={onWithdraw}>
        <ArrowUpFromLine className="h-3.5 w-3.5" />
        Withdraw funds
      </FinanceButton>
    </div>
  );
}

function SummaryLine({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-zinc-600 dark:text-zinc-400">{label}</span>
      <span
        className={`max-w-[65%] break-all text-right font-medium text-zinc-900 dark:text-white ${mono ? 'font-mono text-xs' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3 text-xs">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span
        className={`max-w-[65%] break-all text-right font-medium text-zinc-900 dark:text-white ${mono ? 'font-mono text-[11px]' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}
