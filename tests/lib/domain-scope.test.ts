import { beforeEach, describe, expect, it, vi } from 'vitest';
import { managedListingWhere, userManagesListing } from '@/lib/org-scope';
import { canAccessConversation } from '@/lib/conversation-access';
import { estateAgreementScope } from '@/lib/domains/legal';
import { managerConversationFilter } from '@/lib/domains/messaging';
import { receivesApplicationNotice } from '@/lib/domains/rentals';
import { ledgerScope } from '@/lib/domains/payments';
import { managerScopes, type MemberGrant } from '@/lib/domains/management';

const db = vi.hoisted(() => ({
  organisation: { findMany: vi.fn(), findUnique: vi.fn() },
  orgMember: { findMany: vi.fn(), findUnique: vi.fn() },
  listing: { findFirst: vi.fn() },
  booking: { findUnique: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));

const manager = { id: 'manager', role: 'estate_manager' };
const org = { id: 'estate', name: 'Estate', ownerId: 'owner', maxUnits: 10 };
const member = {
  orgId: org.id, status: 'active', role: 'manager', scope: 'selected',
  invitationRevokedAt: null, invitationStatus: 'accepted',
  propertyIds: ['flat-1', 'flat-1', null, ''], includeFutureProperties: false,
  permissions: ['view_communications', 'view_payments'],
} satisfies MemberGrant & { orgId: string };

beforeEach(() => {
  vi.resetAllMocks();
  db.organisation.findMany.mockResolvedValue([{ id: 'owned' }]);
  db.organisation.findUnique.mockResolvedValue(org);
  db.orgMember.findUnique.mockResolvedValue(member);
  db.orgMember.findMany.mockResolvedValue([
    member, { ...member, orgId: 'future', scope: 'future' },
    { ...member, orgId: 'removed', status: 'removed' },
    { ...member, orgId: 'revoked', invitationStatus: 'revoked' },
    { ...member, orgId: 'empty', propertyIds: [] },
    { ...member, orgId: 'staff', role: 'maintenance' },
    { ...member, orgId: 'owned' },
  ]);
});

describe('organisation grants across domains', () => {
  const assigned = { orgId: org.id, listingId: { in: ['flat-1'] } };
  const orgListings = { OR: [{ orgId: 'owned' }, assigned, { orgId: 'future' }] };

  it('uses the same organisation and listing pairs for collection and record checks', async () => {
    const where = await managedListingWhere(manager.id);
    expect(where).toEqual({ OR: [{ ownerId: manager.id }, { orgListings: { some: orgListings } }] });
    db.listing.findFirst.mockResolvedValue(null);
    expect(await userManagesListing(manager.id, 'not-assigned')).toBe(false);
    expect(db.listing.findFirst).toHaveBeenCalledWith({
      where: { id: 'not-assigned', ...where }, select: { id: true },
    });
  });

  it('checks agreements and each source of tenant suggestions against the same scope', async () => {
    const scope = await estateAgreementScope(manager.id);
    expect(scope.orgListings).toEqual(orgListings);
    const listing = { orgListings: { some: orgListings } };
    expect(scope.agreements.OR).toEqual([{ landlordId: manager.id }, { listing }]);
    expect(scope.tenants.OR).toEqual([
      { tenantApplications: { some: { listing } } },
      { tenantAgreements: { some: { listing } } },
      { currentlyRentingUnits: { some: { OR: [
        { organizationId: 'owned' }, { organizationId: 'estate', listingId: { in: ['flat-1'] } },
        { organizationId: 'future' },
      ] } } },
    ]);
  });

  it('keeps an empty snapshot empty and preserves the direct owner path', async () => {
    db.organisation.findMany.mockResolvedValue([]);
    db.orgMember.findMany.mockResolvedValue([{ ...member, scope: 'current', propertyIds: [] }]);
    expect(await managerScopes(manager.id)).toEqual([]);
    expect(await managedListingWhere(manager.id)).toEqual({ ownerId: manager.id });
    expect((await estateAgreementScope(manager.id)).hasListings).toBe(false);
  });

  it('only notifies managers who can see that listing', () => {
    expect(receivesApplicationNotice(member, 'flat-1')).toBe(true);
    expect(receivesApplicationNotice(member, 'flat-2')).toBe(false);
    expect(receivesApplicationNotice({ ...member, invitationRevokedAt: new Date() }, 'flat-1')).toBe(false);
    expect(receivesApplicationNotice({ ...member, role: 'accountant' }, 'flat-1')).toBe(false);
  });

  it('keeps older accountant seats separate from empty or malformed selected assignments', () => {
    const scope = (changes: Partial<MemberGrant>) => ledgerScope({
      allowed: true, org, access: 'member', member: { ...member, role: 'accountant', ...changes },
    });
    expect(scope({ scope: 'current', propertyIds: [] })).toEqual({ all: true, listingIds: [] });
    expect(scope({ propertyIds: [] })).toEqual({ all: false, listingIds: [] });
    expect(scope({ scope: 'current', propertyIds: null })).toEqual({ all: false, listingIds: [] });
    expect(scope({ scope: 'future', invitationStatus: 'revoked' })).toBeNull();
  });
});

describe('managed conversations', () => {
  const conversation = { orgId: org.id, listingId: 'flat-1', participants: [{ userId: manager.id, role: manager.role }] };
  it('binds the SQL candidate listing to its organisation before pagination', async () => {
    const filter = await managerConversationFilter(manager.id);
    expect(filter.sql).toContain('(org_id = ? AND listing_id IN (?))');
    expect(filter.sql).toContain('org_id IS NULL AND participants');
    expect(filter.values.slice(1)).toEqual(['owned', 'estate', 'flat-1', 'future']);
    expect(await canAccessConversation(manager, conversation)).toBe(true);
    expect(await canAccessConversation(manager, { ...conversation, listingId: 'flat-2', propertyId: 'flat-1' })).toBe(false);
  });

  it.each([{ permissions: [] }, { status: 'removed' }, { invitationStatus: 'revoked' }, { invitationRevokedAt: new Date() }])(
    'rechecks a stored manager participant against current access %j', async change => {
      db.orgMember.findUnique.mockResolvedValue({ ...member, ...change });
      expect(await canAccessConversation(manager, conversation)).toBe(false);
      expect(await canAccessConversation(manager, { participants: conversation.participants })).toBe(true);
    },
  );

  it('rejects a booking in another organisation even if the manager is stored on the thread', async () => {
    db.booking.findUnique.mockResolvedValue({ listing: { id: 'flat-1', orgListings: [{ orgId: 'another' }] } });
    expect(await canAccessConversation(manager, { ...conversation, bookingId: 'stay' })).toBe(false);
    expect(db.orgMember.findUnique).not.toHaveBeenCalled();
  });
});
