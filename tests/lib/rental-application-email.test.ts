import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyRentalApplication } from '@/lib/email/rental-application';

const m = vi.hoisted(() => ({
  listing: vi.fn(),
  direct: vi.fn(),
  property: vi.fn(),
  users: vi.fn(),
  preference: vi.fn(),
  send: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    listing: { findUnique: m.listing },
    agentAssignment: { findMany: m.direct },
    agentPropertyAssignment: { findMany: m.property },
    user: { findMany: m.users },
  },
}));
vi.mock('@/lib/notification-service', () => ({
  notificationService: { shouldNotifyUser: m.preference },
}));
vi.mock('@/lib/email', () => ({ sendEmail: m.send }));

const application = {
  id: 'application-1',
  listingId: 'listing',
  tenantId: 'tenant',
  landlordId: 'owner',
  tenant: { fullName: 'Ada' },
  listing: { title: 'Garden Court', listingType: 'rent' as const },
  rejectionReason: 'Applicant-facing reason',
  landlordNotes: 'Private reviewer notes',
};
const accounts = [
  { id: 'owner', role: 'landlord' },
  { id: 'tenant', role: 'tenant' },
  { id: 'agent', role: 'agent' },
  { id: 'second', role: 'agent' },
  { id: 'other', role: 'agent' },
].map((account) => ({ ...account, fullName: account.id, email: account.id + '@example.test' }));
const mandate = (agentId: string, permissions = ['view_applications'], unitIds: string[] = []) => ({
  agentId,
  permissions,
  unitIds,
});
beforeEach(() => {
  vi.resetAllMocks();
  m.listing.mockResolvedValue({
    propertyId: null,
    space: { propertyId: 'property' },
    unitId: 'unit',
  });
  m.direct.mockResolvedValue([mandate('agent'), mandate('other', ['view_documents'])]);
  m.property.mockResolvedValue([
    mandate('agent'),
    mandate('second', ['manage_tenancy'], ['unit']),
    mandate('other'),
    mandate('wrong-unit', ['view_applications'], ['another-unit']),
  ]);
  m.users.mockImplementation(async ({ where }) => {
    expect(where).toMatchObject({ isActive: true, isBanned: false });
    const [primary, agents] = where.OR;
    return accounts.filter(
      (a) => a.id === primary.id || (a.role === agents.role && agents.id.in.includes(a.id))
    );
  });
  m.preference.mockResolvedValue(true);
  m.send.mockResolvedValue(true);
});

describe('rental application email routing', () => {
  it.each(['pending', 'withdrawn'] as const)(
    'sends %s to the owner and eligible reviewers',
    async (status) => {
      await notifyRentalApplication({ ...application, status });
      expect(m.send.mock.calls.map(([mail]) => mail.to).sort()).toEqual([
        'agent@example.test',
        'owner@example.test',
        'second@example.test',
      ]);
      expect(m.direct.mock.calls[0][0].where).toMatchObject({
        listingId: 'listing',
        status: 'active',
        revokedAt: null,
        invite: { landlordId: 'owner' },
        OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: expect.any(Date) } }],
        AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: expect.any(Date) } }] }],
      });
      expect(m.property.mock.calls[0][0].where).toMatchObject({
        propertyId: 'property',
        status: 'active',
        revokedAt: null,
      });
      expect(m.users.mock.calls[0][0].where.OR[1].id.in.sort()).toEqual(['agent', 'second']);
      for (const [mail] of m.send.mock.calls) {
        expect(mail.text).toContain(
          mail.to.startsWith('owner')
            ? '/dashboard/landlord/applications/application-1'
            : '/dashboard/agent/applications?applicationId=application-1'
        );
        expect(mail.text).not.toContain(application.landlordNotes);
        expect(mail.text).not.toContain(application.rejectionReason);
      }
    }
  );

  it.each(['under_review', 'accepted', 'rejected'] as const)(
    'sends %s only to the applicant',
    async (status) => {
      await notifyRentalApplication({ ...application, status }, 'pending');
      expect(m.send).toHaveBeenCalledTimes(1);
      const mail = m.send.mock.calls[0][0];
      expect(mail.to).toBe('tenant@example.test');
      expect(mail.text).toContain('/dashboard/tenant/applications/application-1');
      expect(mail.html).toContain('/brand/propatibox-logo-light.png');
      expect(mail.text.includes(application.rejectionReason)).toBe(status === 'rejected');
      expect(mail.text).not.toContain(application.landlordNotes);
      expect(m.direct).not.toHaveBeenCalled();
    }
  );

  it('describes a reopened application accurately', async () => {
    await notifyRentalApplication({ ...application, status: 'pending' }, 'under_review');
    expect(m.send.mock.calls[0][0].subject).toContain('back in the review queue');
  });
  it('honours email and screening preferences', async () => {
    m.preference.mockResolvedValue(false);
    await notifyRentalApplication({ ...application, status: 'accepted' }, 'pending');
    expect(m.preference).toHaveBeenCalledWith('tenant', 'screening', 'email');
    expect(m.send).not.toHaveBeenCalled();
  });
  it('skips unchanged statuses and non-rental applications', async () => {
    await notifyRentalApplication({ ...application, status: 'accepted' }, 'accepted');
    await notifyRentalApplication(
      {
        ...application,
        status: 'accepted',
        listing: { ...application.listing, listingType: 'sale' },
      },
      'pending'
    );
    expect(m.users).not.toHaveBeenCalled();
  });
  it('isolates provider failures after a successful write', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      m.send.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce(false);
      await notifyRentalApplication({ ...application, status: 'pending' });
      expect(m.send).toHaveBeenCalledTimes(3);
      expect(logged).toHaveBeenCalledTimes(2);
    } finally {
      logged.mockRestore();
    }
  });
});
