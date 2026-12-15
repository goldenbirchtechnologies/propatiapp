import {
  initiatePaymentSchema,
  recordIdSchema,
  transactionFiltersSchema,
} from '@/lib/validators';
import { describe, expect, it } from 'vitest';

const cuid = `c${'a'.repeat(24)}`;

describe('Prisma record ID validation', () => {
  it('accepts CUIDs and legacy UUIDs', () => {
    expect(recordIdSchema.parse(cuid)).toBe(cuid);
    expect(recordIdSchema.parse('550e8400-e29b-41d4-a716-446655440000')).toBe(
      '550e8400-e29b-41d4-a716-446655440000',
    );
  });

  it('accepts CUID agreement and listing filters in payment payloads', () => {
    expect(
      initiatePaymentSchema.parse({
        listingId: cuid,
        agreementId: cuid,
        type: 'rent',
        amount: 100000,
      }),
    ).toMatchObject({ listingId: cuid, agreementId: cuid });

    expect(transactionFiltersSchema.parse({ agreementId: cuid })).toMatchObject({
      agreementId: cuid,
    });
  });

  it('still rejects malformed record IDs', () => {
    expect(() => recordIdSchema.parse('not-an-id')).toThrow();
  });
});
