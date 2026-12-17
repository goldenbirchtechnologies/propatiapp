import { beforeEach, describe, expect, it, vi } from 'vitest';
import { upsertDossier } from '@/lib/onboarding/dossier';

var mockDossierUpsert: ReturnType<typeof vi.fn>;
var mockUserUpdate: ReturnType<typeof vi.fn>;

vi.mock('@/lib/prisma', () => {
  mockDossierUpsert = vi.fn();
  mockUserUpdate = vi.fn();
  return {
    prisma: {
      rentalApplicationDossier: { upsert: (...args: unknown[]) => (mockDossierUpsert as any)(...args) },
      user: { update: (...args: unknown[]) => (mockUserUpdate as any)(...args) },
    },
  };
});

describe('upsertDossier money normalization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDossierUpsert.mockResolvedValue({ id: 'dossier_1' });
    mockUserUpdate.mockResolvedValue({ id: 'user_1' });
  });

  it('converts form-submitted numeric income to BigInt for both records', async () => {
    await upsertDossier('user_1', {
      employmentStatus: 'employed',
      yearlyIncome: 9_600_000,
    });

    const dossierArgs = mockDossierUpsert.mock.calls[0][0];
    expect(dossierArgs.create.yearlyIncome).toBe(BigInt(9_600_000));
    expect(dossierArgs.update.yearlyIncome).toBe(BigInt(9_600_000));

    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: 'user_1' },
      data: {
        employmentStatus: 'employed',
        yearlyIncome: BigInt(9_600_000),
      },
    });
  });
});
