import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), transaction: vi.fn(), lock: vi.fn(), findSource: vi.fn(), count: vi.fn(), upsert: vi.fn(),
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: { $transaction: mocks.transaction } }));

import { POST } from '@/app/api/wallet/disburse/tax-assessments/route';

const body = {
  sourceId: 'collection-1', vatMode: 'inclusive', reimbursementAmount: '0',
  recipientKind: 'non_corporate', recipientResidency: 'resident', recipientTinValid: true,
  payerRequiredToWithhold: true, payerSmallCompany: false, evidenceReference: 'INV-2026-12-009',
};
const send = (value: unknown) => POST(new NextRequest('http://localhost/api/wallet/disburse/tax-assessments', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
  mocks.auth.mockResolvedValue({ user: { id: 'admin-1', role: 'admin' } });
  mocks.findSource.mockResolvedValue({ id: 'collection-1', type: 'rent', status: 'in_escrow',
    amount: BigInt(107500), payeeAmount: BigInt(107500), currency: 'NGN', listing: { countryId: 'NG' },
    paystackData: { metadata: { collectionType: 'managed', managedById: 'manager-1' } } });
  mocks.count.mockResolvedValue(0);
  mocks.upsert.mockImplementation(async ({ create }) => ({ ...create, reviewedAt: new Date() }));
  mocks.transaction.mockImplementation(async fn => fn({ $queryRaw: mocks.lock,
    transaction: { findUnique: mocks.findSource }, landlordDisbursement: { count: mocks.count },
    collectionTaxAssessment: { upsert: mocks.upsert } }));
});
afterEach(() => vi.useRealTimers());

describe('admin collection tax assessment', () => {
  it('derives the VAT-exclusive base and rent rate on the server', async () => {
    const response = await send({ ...body, whtRate: 0, taxableBaseKobo: '1' });
    expect(response.status).toBe(200);
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({
      invoiceTotalKobo: BigInt(107500), vatKobo: BigInt(7500), taxableBaseKobo: BigInt(100000),
      standardRate: 10, appliedRate: 10, ruleVersion: '2024', reviewedById: 'admin-1',
    }) }));
  });

  it('does not alter tax facts after a disbursement request exists', async () => {
    mocks.count.mockResolvedValue(1);
    const response = await send(body);
    expect(response.status).toBe(400);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('rejects a monthly value below the invoice before applying the small-company exemption', async () => {
    const response = await send({ ...body, payerSmallCompany: true, monthlyTransactionValue: '1000' });
    expect(response.status).toBe(400);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('requires an administrator', async () => {
    mocks.auth.mockResolvedValue(new NextResponse(null, { status: 403 }));
    const response = await send(body);
    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
