import {
  queryConnectVending,
  remitaPrepaidProductCode,
  remitaVendingConfigured,
  validateConnectMeter,
  vendConnectElectricity,
} from '@/lib/remita/connect';
import type { ElectricityCapabilityKind } from '@prisma/client';
import {
  ElectricityProviderUnavailableError,
  type ElectricityProviderAdapter,
  type ElectricityVendingResult,
  type VerifiedMeterResult,
} from './types';

const supports = new Set<ElectricityCapabilityKind>([
  'meter_verification',
  'prepaid_vending',
  'transaction_verification',
  'token_retrieval',
]);

function requireConfigured() {
  if (!remitaVendingConfigured())
    throw new ElectricityProviderUnavailableError(
      'Remita electricity vending is not configured for this environment.',
    );
}

function resultStatus(status: string | null | undefined, token?: string | null): ElectricityVendingResult['status'] {
  const normalized = (status || '').toLowerCase();
  if (token) return 'successful';
  if (['success', 'successful', 'paid', 'completed', 'delivered'].includes(normalized)) return 'successful';
  if (['failed', 'failure', 'reversed', 'cancelled'].includes(normalized)) return 'failed';
  if (['pending', 'processing', 'in_progress', 'in-progress'].includes(normalized)) return 'pending';
  return 'unknown';
}

function toVendingResult(result: Awaited<ReturnType<typeof vendConnectElectricity>>, fallback: string): ElectricityVendingResult {
  return {
    providerReference: result.clientReference || result.paymentIdentifier || fallback,
    status: resultStatus(result.status, result.token),
    ...(result.token ? { token: result.token } : {}),
    ...(result.unit == null ? {} : { units: result.unit }),
    amount: result.amount,
  };
}

export const remitaElectricityProvider: ElectricityProviderAdapter = {
  code: 'remita',
  supports,

  async verifyMeter(meterNumber, disco): Promise<VerifiedMeterResult> {
    requireConfigured();
    const productCode = remitaPrepaidProductCode(disco);
    if (!productCode) throw new Error('Remita does not have a reviewed prepaid product for this DisCo.');
    const result = await validateConnectMeter(productCode, meterNumber);
    const providerReference =
      typeof result.transactionRef === 'string'
        ? result.transactionRef
        : typeof result.uniqueIdentifier === 'string'
          ? result.uniqueIdentifier
          : undefined;
    return {
      meterNumber: result.meterNumber || result.accountNumber || meterNumber,
      disco,
      meterType: 'prepaid',
      providerReference,
    };
  },

  async vend({ meterNumber, amount, reference, productCode, phoneNumber }) {
    requireConfigured();
    if (!productCode) throw new Error('A reviewed Remita electricity product is required.');
    const result = await vendConnectElectricity({
      productCode,
      clientReference: reference,
      amount,
      accountNumber: meterNumber,
      phoneNumber,
    });
    return toVendingResult(result, reference);
  },

  async getTransaction(providerReference) {
    requireConfigured();
    const result = await queryConnectVending(providerReference);
    return toVendingResult(result, providerReference);
  },
};

