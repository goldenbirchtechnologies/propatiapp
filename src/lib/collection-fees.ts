import { plans } from './plans';
import config from '@/config/platform-config.json';

export function collectionFees(
  type: string,
  base: number,
  options: { plan?: string; renewal?: boolean; agentFee?: number; vat?: boolean } = {},
) {
  if (!Number.isSafeInteger(base) || base <= 0) throw new Error('Invalid payment amount');
  const rules = config.transactionFees;
  const plan = plans[options.plan || 'ESTATE_FREE'];
  const service = type === 'service_charge';
  const rent = type === 'rent';
  const sale = type === 'sale';
  const rate = rent
    ? options.renewal
      ? rules.long_term_rent.renewalPlatformFeeRate
      : rules.long_term_rent.initialPlatformFeeRate
    : sale
      ? rules.property_sale.platformCommissionRate
      : type === 'short_let'
        ? rules.shortlet.platformCommissionRate
        : 0;
  const platformFee = service
    ? Math.min(Math.round((base * plan.feeBps) / 10000), plan.cap * 100)
    : Math.round(base * rate);
  const vat = options.vat ? Math.round(platformFee * config.vat.rate) : 0;
  const subtotal = base + platformFee + vat;
  const local = config.gatewayFees.local;
  const flat = subtotal / (1 - local.rate) < 250000 ? 0 : local.flatKobo;
  const gateway = service
    ? Math.min(local.capKobo, Math.ceil((subtotal + flat) / (1 - local.rate)) - subtotal)
    : 0;
  const amount = service ? subtotal + gateway : base;
  // Deduct the platform share from an existing agency component only.
  const agentCommission =
    (rent && !options.renewal) || sale
      ? Math.max(0, Math.min(base, options.agentFee || 0) - platformFee - vat)
      : 0;
  const payeeAmount = amount - platformFee - agentCommission - vat - gateway;
  return { base, amount, platformFee, vat, gateway, agentCommission, payeeAmount };
}
