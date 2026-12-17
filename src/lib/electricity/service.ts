import { randomBytes } from 'node:crypto';
import type { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { paystack } from '@/lib/paystack';
import { getAppUrl } from '@/lib/urls';
import { getElectricityMeterScope } from './access';
import { getElectricityProviderAdapter } from './providers/registry';
import { remitaPrepaidProductCode, remitaVendingConfigured } from '@/lib/remita/connect';
import type { ElectricityVendingResult } from './providers/types';
import { encryptElectricityToken, isElectricityTokenVaultConfigured } from './token-vault';

export class ElectricityServiceError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = 'ElectricityServiceError';
  }
}

const REMITA_CAPABILITIES = [
  'meter_verification',
  'prepaid_vending',
  'transaction_verification',
  'token_retrieval',
] as const;

export async function ensureRemitaElectricityProvider() {
  const adapter = getElectricityProviderAdapter('remita');
  if (!adapter || !remitaVendingConfigured()) return null;

  const provider = await prisma.electricityProvider.upsert({
    where: { code: 'remita' },
    update: {
      name: 'Remita Electricity',
      status: 'connected',
      environment: 'demo',
      credentialEnvRef: 'REMITA_API_SECRET_KEY',
      integrationNotes: 'RemitaConnect electricity validation, prepaid vending, and transaction requery.',
    },
    create: {
      code: 'remita',
      name: 'Remita Electricity',
      status: 'connected',
      environment: 'demo',
      credentialEnvRef: 'REMITA_API_SECRET_KEY',
      integrationNotes: 'RemitaConnect electricity validation, prepaid vending, and transaction requery.',
    },
  });

  await Promise.all(
    REMITA_CAPABILITIES.map((capability) =>
      prisma.electricityProviderCapability.upsert({
        where: { providerId_capability: { providerId: provider.id, capability } },
        update: { enabled: true, confirmedAt: new Date(), notes: 'Confirmed against the RemitaConnect Vending Bills API.' },
        create: { providerId: provider.id, capability, enabled: true, confirmedAt: new Date(), notes: 'Confirmed against the RemitaConnect Vending Bills API.' },
      }),
    ),
  );
  return provider;
}

function reference() {
  return `ELECTRICITY_${Date.now()}_${randomBytes(5).toString('hex')}`.toUpperCase();
}

function auditDetails(value: Record<string, unknown>): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

async function scopedMeter(meterId: string, userId: string, role: UserRole) {
  const scope = await getElectricityMeterScope(userId, role);
  const meter = await prisma.electricityMeter.findFirst({
    where: { AND: [scope, { id: meterId, registrationStatus: 'active' }] },
    include: { vendingProvider: true },
  });
  if (!meter) throw new ElectricityServiceError('Meter not found or you do not have access to it.', 404);
  return meter;
}

export async function validateElectricityMeter(meterId: string, user: { id: string; role: UserRole }) {
  const meter = await scopedMeter(meterId, user.id, user.role);
  if (meter.meterType === 'postpaid') throw new ElectricityServiceError('Only prepaid meters can be vended through Remita.', 409);
  const productCode = remitaPrepaidProductCode(meter.disco);
  if (!productCode) throw new ElectricityServiceError('This DisCo does not have a reviewed Remita prepaid product yet.', 409);
  const provider = await ensureRemitaElectricityProvider();
  if (!provider) throw new ElectricityServiceError('Remita electricity vending is not configured.', 503);
  const adapter = getElectricityProviderAdapter(provider.code);
  if (!adapter?.verifyMeter) throw new ElectricityServiceError('Remita meter validation is unavailable.', 503);

  let result;
  try {
    result = await adapter.verifyMeter(meter.meterNumber, meter.disco || undefined);
  } catch (error) {
    console.error('Electricity meter validation failed:', error instanceof Error ? error.message : 'provider error');
    throw new ElectricityServiceError('Remita could not validate this meter. Check the meter number and DisCo.', 502);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.electricityMeter.update({
      where: { id: meter.id },
      data: {
        meterType: 'prepaid',
        verificationStatus: 'verified',
        vendingProviderId: provider.id,
        disco: meter.disco?.trim().toUpperCase() || null,
        lastCommunicationAt: new Date(),
      },
      select: { id: true, meterNumber: true, meterType: true, disco: true, verificationStatus: true },
    });
    await tx.electricityMeterVerification.create({
      data: {
        meterId: meter.id,
        providerId: provider.id,
        requestedById: user.id,
        status: 'verified',
        providerReference: result.providerReference || null,
        disco: saved.disco,
        verifiedMeterType: 'prepaid',
        verifiedAt: new Date(),
      },
    });
    await tx.electricityAuditLog.create({
      data: {
        actorId: user.id,
        action: 'meter_verified',
        targetType: 'electricity_meter',
        targetId: meter.id,
        details: auditDetails({ provider: 'remita', productCode }),
      },
    });
    return saved;
  });
  await prisma.electricityProvider.update({ where: { id: provider.id }, data: { lastHealthcheckAt: new Date(), lastSuccessfulCallAt: new Date() } });
  return updated;
}

export async function createElectricityPurchase(input: {
  meterId: string;
  amount: number;
  idempotencyKey?: string;
  user: { id: string; role: UserRole; email: string };
}) {
  if (!Number.isSafeInteger(input.amount) || input.amount < 500 || input.amount > 10_000_000)
    throw new ElectricityServiceError('Enter a whole naira amount between ₦500 and ₦10,000,000.', 400);
  if (!isElectricityTokenVaultConfigured())
    throw new ElectricityServiceError('Electricity token storage is not configured on this server.', 503);

  const meter = await scopedMeter(input.meterId, input.user.id, input.user.role);
  if (meter.meterType !== 'prepaid') throw new ElectricityServiceError('Select a verified prepaid meter.', 409);
  const productCode = remitaPrepaidProductCode(meter.disco);
  if (!productCode) throw new ElectricityServiceError('This DisCo does not have a reviewed Remita prepaid product yet.', 409);
  const provider = await ensureRemitaElectricityProvider();
  if (!provider) throw new ElectricityServiceError('Remita electricity vending is not configured.', 503);
  if (input.idempotencyKey) {
    const existing = await prisma.electricityTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) {
      if (existing.purchaserId !== input.user.id) throw new ElectricityServiceError('This idempotency key belongs to another account.', 409);
      return { existing: true, transaction: existing, authorizationUrl: null };
    }
  }

  const localReference = reference();
  const roleSlug = input.user.role === 'estate_manager' ? 'estate-manager' : input.user.role;
  const callbackUrl = `${getAppUrl()}/dashboard/${roleSlug}/electricity?reference=${encodeURIComponent(localReference)}`;
  const paystackResponse = await paystack.initializePayment({
    email: input.user.email,
    amount: input.amount * 100,
    reference: localReference,
    callback_url: callbackUrl,
    metadata: { electricity: true, meterId: meter.id, electricityTransactionReference: localReference, productCode },
    channels: ['card', 'bank', 'ussd', 'qr', 'mobile_money', 'bank_transfer'],
  });
  if (!paystackResponse?.data?.authorization_url) throw new ElectricityServiceError('Unable to initialize electricity payment.', 502);

  try {
    const transaction = await prisma.$transaction(async (tx) => {
      const created = await tx.electricityTransaction.create({
        data: {
          reference: localReference,
          idempotencyKey: input.idempotencyKey || undefined,
          meterId: meter.id,
          purchaserId: input.user.id,
          providerId: provider.id,
          amount: input.amount,
          paymentStatus: 'awaiting_payment',
          paymentReference: localReference,
        },
      });
      await tx.electricityAuditLog.create({
        data: {
          actorId: input.user.id,
          action: 'electricity_purchase_created',
          targetType: 'electricity_transaction',
          targetId: created.id,
          details: auditDetails({ reference: localReference, amount: input.amount, productCode, provider: 'remita' }),
        },
      });
      return created;
    });
    return { existing: false, transaction, authorizationUrl: paystackResponse.data.authorization_url };
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2002' && input.idempotencyKey) {
      const existing = await prisma.electricityTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing && existing.purchaserId === input.user.id) return { existing: true, transaction: existing, authorizationUrl: null };
    }
    throw error;
  }
}

function normalizeProviderReference(result: ElectricityVendingResult, fallback: string) {
  return result.providerReference || fallback;
}

async function applyVendingResult(transactionId: string, result: ElectricityVendingResult, actorId: string, reconciled = false) {
  const tokenCiphertext = result.token ? encryptElectricityToken(result.token) : undefined;
  const successful = result.status === 'successful';
  const pending = result.status === 'pending';
  const vendingStatus = successful ? 'successful' : pending ? 'pending' : result.status === 'failed' ? 'failed' : 'reconciliation_required';
  const tokenDeliveryStatus = successful && tokenCiphertext ? 'delivered' : successful ? 'retrieval_required' : pending || vendingStatus === 'reconciliation_required' ? 'pending' : 'not_available';
  const now = new Date();
  const transaction = await prisma.$transaction(async (tx) => {
    const updated = await tx.electricityTransaction.update({
      where: { id: transactionId },
      data: {
        providerReference: normalizeProviderReference(result, transactionId),
        vendingStatus,
        tokenDeliveryStatus,
        ...(result.amount == null ? {} : { amount: result.amount }),
        ...(result.units == null ? {} : { unitsPurchased: result.units }),
        ...(tokenCiphertext ? { tokenCiphertext } : {}),
        ...(successful ? { vendedAt: now } : {}),
        ...(successful && tokenCiphertext ? { deliveredAt: now } : {}),
        ...(reconciled ? { reconciledAt: now } : {}),
      },
    });
    await tx.electricityAuditLog.create({
      data: {
        actorId,
        action: reconciled ? 'electricity_vending_reconciled' : 'electricity_vending_updated',
        targetType: 'electricity_transaction',
        targetId: transactionId,
        details: auditDetails({ status: vendingStatus, tokenDelivered: Boolean(tokenCiphertext), providerReference: result.providerReference }),
      },
    });
    return updated;
  });
  if (transaction.providerId) await prisma.electricityProvider.update({ where: { id: transaction.providerId }, data: { lastSuccessfulCallAt: successful ? now : undefined } });
  return transaction;
}

async function vendClaimedTransaction(transactionId: string) {
  const transaction = await prisma.electricityTransaction.findUnique({ where: { id: transactionId }, include: { meter: true, provider: true } });
  if (!transaction) throw new ElectricityServiceError('Electricity transaction not found.', 404);
  if (!isElectricityTokenVaultConfigured())
    return applyVendingResult(transaction.id, { providerReference: transaction.reference, status: 'unknown' }, transaction.purchaserId);
  const adapter = transaction.provider ? getElectricityProviderAdapter(transaction.provider.code) : null;
  const productCode = remitaPrepaidProductCode(transaction.meter.disco);
  if (!adapter?.vend || !productCode) {
    return applyVendingResult(transaction.id, { providerReference: transaction.reference, status: 'unknown' }, transaction.purchaserId);
  }
  try {
    const result = await adapter.vend({ meterNumber: transaction.meter.meterNumber, amount: Number(transaction.amount), reference: transaction.reference, productCode });
    return applyVendingResult(transaction.id, result, transaction.purchaserId);
  } catch (error) {
    console.error('Electricity vending requires reconciliation:', error instanceof Error ? error.message : 'provider error');
    return applyVendingResult(transaction.id, { providerReference: transaction.reference, status: 'unknown' }, transaction.purchaserId);
  }
}

export async function confirmElectricityPayment(raw: Record<string, unknown>) {
  const referenceValue = raw.reference;
  const amountValue = raw.amount;
  const currency = String(raw.currency || 'NGN');
  if (typeof referenceValue !== 'string' || !Number.isSafeInteger(Number(amountValue))) return { found: false };
  const transaction = await prisma.electricityTransaction.findFirst({ where: { paymentReference: referenceValue }, include: { meter: true, provider: true } });
  if (!transaction) return { found: false };
  if (Number(transaction.amount) * 100 !== Number(amountValue) || currency !== 'NGN') throw new ElectricityServiceError('Payment amount or currency does not match the electricity order.', 409);
  if (transaction.paymentStatus === 'failed') return { found: true, transaction };
  const claimed = await prisma.electricityTransaction.updateMany({
    where: { id: transaction.id, paymentStatus: { in: ['created', 'awaiting_payment'] }, vendingStatus: 'not_initiated' },
    data: { paymentStatus: 'paid', paidAt: new Date(), vendingStatus: 'processing', tokenDeliveryStatus: 'pending' },
  });
  if (!claimed.count) return { found: true, transaction: await prisma.electricityTransaction.findUnique({ where: { id: transaction.id } }) };
  return { found: true, transaction: await vendClaimedTransaction(transaction.id) };
}

export async function failElectricityPayment(raw: Record<string, unknown>) {
  const referenceValue = raw.reference;
  if (typeof referenceValue !== 'string') return false;
  const result = await prisma.electricityTransaction.updateMany({
    where: { paymentReference: referenceValue, paymentStatus: { in: ['created', 'awaiting_payment'] } },
    data: { paymentStatus: 'failed', vendingStatus: 'failed', tokenDeliveryStatus: 'not_available' },
  });
  return result.count > 0;
}

export async function verifyElectricityPayment(referenceValue: string, user: { id: string; role: string }) {
  const transaction = await prisma.electricityTransaction.findFirst({ where: { paymentReference: referenceValue } });
  if (!transaction || (user.role !== 'admin' && transaction.purchaserId !== user.id)) throw new ElectricityServiceError('Electricity transaction not found.', 404);
  if (transaction.paymentStatus === 'awaiting_payment' || transaction.paymentStatus === 'created') {
    const result = await paystack.verifyPayment(referenceValue);
    const data = result.data;
    if (!result.status || !data || data.reference !== referenceValue || data.currency !== 'NGN' || data.amount !== Number(transaction.amount) * 100)
      throw new ElectricityServiceError('The payment provider could not confirm this electricity payment.', 502);
    if (data.status === 'success') await confirmElectricityPayment(data as unknown as Record<string, unknown>);
    else if (data.status === 'failed' || data.status === 'abandoned') await failElectricityPayment(data as unknown as Record<string, unknown>);
  }
  return prisma.electricityTransaction.findUnique({ where: { id: transaction.id }, select: { id: true, reference: true, paymentStatus: true, vendingStatus: true, tokenDeliveryStatus: true, providerReference: true } });
}

export async function reconcileElectricityTransaction(transactionId: string, actorId: string) {
  const transaction = await prisma.electricityTransaction.findUnique({ where: { id: transactionId }, include: { meter: true, provider: true } });
  if (!transaction) throw new ElectricityServiceError('Electricity transaction not found.', 404);
  if (transaction.paymentStatus !== 'paid') throw new ElectricityServiceError('The electricity payment is not confirmed.', 409);
  if (transaction.vendingStatus === 'successful' && transaction.tokenDeliveryStatus === 'delivered') return transaction;
  const adapter = transaction.provider ? getElectricityProviderAdapter(transaction.provider.code) : null;
  if (!adapter?.getTransaction) throw new ElectricityServiceError('The vending provider cannot requery this transaction.', 503);
  try {
    const result = await adapter.getTransaction(transaction.providerReference || transaction.reference);
    return applyVendingResult(transaction.id, result, actorId, true);
  } catch (error) {
    console.error('Electricity vending requery failed:', error instanceof Error ? error.message : 'provider error');
    throw new ElectricityServiceError('The provider could not requery this transaction. It remains pending.', 502);
  }
}

