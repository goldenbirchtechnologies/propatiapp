import type { WalletTransactionStatus, WalletTransactionType } from '@prisma/client';

export const MIN_DEPOSIT = 100;
export const MIN_WITHDRAWAL = 500;
export const PAGE_SIZE = 10;

export const transactionTypes = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  transfer: 'Transfer',
  adjustment: 'Adjustment',
  escrow_credit: 'Escrow credit',
  refund: 'Refund',
} satisfies Record<WalletTransactionType, string>;

export const transactionStatuses = {
  success: 'Successful',
  pending: 'Pending',
  failed: 'Failed',
  reversed: 'Reversed',
} satisfies Record<WalletTransactionStatus, string>;

export type WalletEntry = {
  id: string;
  reference: string | null;
  description: string | null;
  channel: string | null;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amount: number;
  fee: number;
  currency: string;
  createdAt: string;
  direction: 'in' | 'out' | null;
};

export type ActivityPage = { items: WalletEntry[]; total: number };
export type WalletSummary = {
  available: number;
  reserved: number;
  locked: boolean;
  currency: string;
  incoming: number;
  outgoing: number;
  pendingDeposits: number;
};

export type WalletResult = {
  reference: string;
  status: WalletTransactionStatus;
  amount: number;
};

// The wallet stores decimal naira. Only integer kobo cross the payment boundary.
export function parseAmount(input: unknown) {
  if (typeof input !== 'number' && typeof input !== 'string') return 0;
  const value = String(input).trim();
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(value)) return 0;
  return Math.round(Number(value) * 100);
}

export function availableKobo(balance: number, reserved: number) {
  return Math.max(0, Math.round(balance * 100) - Math.round(reserved * 100));
}

export const formatMoney = (value: number, currency = 'NGN') =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency, minimumFractionDigits: 2 }).format(value);

export function canCheckStatus(reference: string | null) {
  return !!reference && /^(wdep-|twd-)[a-f0-9]{32}$/.test(reference);
}
