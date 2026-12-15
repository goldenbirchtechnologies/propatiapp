import { collectionFees } from './collection-fees';

export interface FeeBreakdown {
  platformFee: number; // in kobo
  agentCommission: number; // in kobo
  payeeAmount: number; // in kobo (amount - platformFee - agentCommission)
}

// An agent allocation must be supplied by the listing or agreement.
export function computeFees(
  type: string,
  amountKobo: number,
  hasAgent = false,
  agencyFeeKobo = 0,
): FeeBreakdown {
  return collectionFees(type, amountKobo, { agentFee: hasAgent ? agencyFeeKobo : 0 });
}

/**
 * Format currency from kobo to Naira string
 */
export function formatCurrencyKobo(amount: number | bigint): string {
  const num = typeof amount === 'bigint' ? Number(amount) : amount;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Format fee breakdown for display
 */
export function formatFeeBreakdown(breakdown: FeeBreakdown) {
  return {
    platformFee: formatCurrencyKobo(breakdown.platformFee),
    agentCommission: formatCurrencyKobo(breakdown.agentCommission),
    payeeAmount: formatCurrencyKobo(breakdown.payeeAmount),
  };
}
