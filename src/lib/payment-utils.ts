import { collectionFees } from './collection-fees';

/**
 * Payment utility functions for PropatiBox
 * Handles amount formatting, fee calculations, and Paystack integration
 */

export function formatAmount(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

export function formatAmountFromKobo(kobo: number): string {
  const naira = kobo / 100;
  return `₦${naira.toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

/**
 * Calculate platform fee based on transaction type
 * @param amount - Amount in kobo
 * @param type - Transaction type
 * @returns Platform fee in kobo
 */
export function calculatePlatformFee(amount: number, type: string): number {
  return amount > 0 ? collectionFees(type, amount).platformFee : 0;
}

export function calculatePaymentBreakdown(
  amount: number,
  type: string,
  hasAgent = false,
  agencyFeeKobo = 0,
) {
  const fees =
    amount > 0 ? collectionFees(type, amount, { agentFee: hasAgent ? agencyFeeKobo : 0 }) : null;
  return {
    amount,
    platformFee: fees?.platformFee ?? 0,
    agentCommission: fees?.agentCommission ?? 0,
    payeeAmount: fees?.payeeAmount ?? 0,
    total: fees?.amount ?? 0,
  };
}

/**
 * Get Paystack public key from environment
 */
export function getPaystackPublicKey(): string {
  return process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '';
}

/**
 * Build Paystack checkout URL
 */
export function buildPaystackCheckoutUrl(authorizationUrl: string): string {
  return authorizationUrl;
}

/**
 * Convert Naira to Kobo (Paystack uses kobo)
 */
export function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

/**
 * Convert Kobo to Naira
 */
export function koboToNaira(kobo: number): number {
  return kobo / 100;
}

/**
 * Get payment type display label
 */
export function getPaymentTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    rent: 'Rent Payment',
    sale: 'Property Sale',
    short_let: 'Short Let',
    caution: 'Caution Deposit',
    service_charge: 'Service Charge',
    subscription: 'Subscription',
  };

  return labels[type] || type;
}

/**
 * Get transaction status color
 */
export function getTransactionStatusColor(status: string): string {
  const colors: Record<string, string> = {
    pending: 'amber',
    in_escrow: 'blue',
    released: 'green',
    completed: 'green',
    failed: 'red',
    refunded: 'gray',
  };

  return colors[status] || 'gray';
}

/**
 * Format transaction reference for display
 */
export function formatTransactionReference(reference: string): string {
  // Take last 8 characters and make uppercase
  return reference.slice(-8).toUpperCase();
}
