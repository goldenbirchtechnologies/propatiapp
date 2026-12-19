import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canManageTeam, resolveWorkspaceContext, workspaceChoices } from '@/lib/workspace-context';
import { canOpenEstateDashboard, workspaceOverview } from '@/lib/workspace-overview';
import { estateSelection, validWorkspaceId, workspaceHref } from '@/lib/workspace-selection';
import { enterEstate, saveEstateSelection } from '@/app/dashboard/workspaces/actions';

const db = vi.hoisted(() => ({
  organisation: { findUnique: vi.fn(), findMany: vi.fn() }, orgMember: { findUnique: vi.fn() },
  orgListing: { findMany: vi.fn(), count: vi.fn() }, transaction: { count: vi.fn() },
  maintenanceTicket: { count: vi.fn() }, agreement: { count: vi.fn() },
}));
const session = vi.hoisted(() => ({ user: vi.fn(), set: vi.fn(), redirect: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('next/headers', () => ({ cookies: async () => ({ set: session.set }) }));
vi.mock('next/navigation', () => ({ redirect: session.redirect }));
vi.mock('@/lib/auth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()), getCurrentUser: session.user,
}));

const actor = { id: 'alice', role: 'estate_manager' as const };
const org = { id: 'org_a', name: 'Harbour', ownerId: 'other' };
const grant = {
  status: 'active', role: 'manager', invitationRevokedAt: null, invitationStatus: 'accepted',
  scope: 'selected', propertyIds: ['one', 'one', '', false], includeFutureProperties: false,
  permissions: ['view_payments', 'view_leases', 'view_maintenance', 'manage_property_operations'],
};
const links = { orgId: org.id, listingId: { in: ['one'] } };

beforeEach(() => {
  vi.resetAllMocks();
  session.user.mockResolvedValue(actor);
  db.organisation.findUnique.mockResolvedValue(org);
  db.orgMember.findUnique.mockResolvedValue(grant);
  db.orgListing.findMany.mockResolvedValue([]);
  db.orgListing.count.mockResolvedValue(0);
  db.transaction.count.mockResolvedValue(7);
  db.agreement.count.mockResolvedValue(3);
  db.maintenanceTicket.count.mockResolvedValue(2);
});

describe('workspace directory and authorization', () => {
  it('queries owned and active seats, returns the owner once, and projects no private fields', async () => {
    db.organisation.findMany.mockResolvedValue([
      { ...org, members: [{ role: 'manager', inviteToken: 'secret' }] },
      { ...org, id: 'mine', ownerId: actor.id, members: [{ role: 'manager' }] },
      { ...org, id: 'removed', members: [] },
    ]);
    expect(await workspaceChoices(actor.id)).toEqual([
      { id: 'mine', name: org.name, seat: 'owner' }, { id: org.id, name: org.name, seat: 'manager' },
    ]);
    const where = { userId: actor.id, status: 'active', invitationRevokedAt: null, invitationStatus: { notIn: ['revoked', 'expired'] } };
    expect(db.organisation.findMany.mock.calls[0][0]).toMatchObject({
      where: { OR: [{ ownerId: actor.id }, { members: { some: where } }] },
      select: { members: { where, take: 1, select: { role: true } } },
    });
  });

  it.each([{ status: 'pending' }, { status: 'removed' }, { invitationStatus: 'expired' },
    { invitationStatus: 'revoked' }, { invitationRevokedAt: new Date() }])('denies invalid memberships %j', async change => {
    db.orgMember.findUnique.mockResolvedValue({ ...grant, ...change });
    expect(await workspaceOverview(actor, org.id)).toBeNull();
    expect(await saveEstateSelection(actor.id, org.id)).toBe(false);
    expect(session.set).not.toHaveBeenCalled();
    expect(db.transaction.count).not.toHaveBeenCalled();
    expect(db.orgListing.findMany).not.toHaveBeenCalled();
  });

  it('gives no implicit platform override on the shared page', async () => {
    db.orgMember.findUnique.mockResolvedValue(null);
    expect(await workspaceOverview({ id: 'root', role: 'admin' }, org.id)).toBeNull();
    expect(db.orgListing.count).not.toHaveBeenCalled();
  });

  it('keeps the current organisation link and individual listing assignment on rows and all counts', async () => {
    db.orgMember.findUnique.mockResolvedValue({ ...grant, includeFutureProperties: true });
    db.orgListing.findMany.mockResolvedValue([
      { listing: { id: 'one', title: 'House', status: 'active', expiresAt: new Date(0) } },
    ]);
    const result = await workspaceOverview(actor, org.id);
    expect(result?.metrics).toEqual({ total: 0, tickets: 2, leases: 3, ledger: 7 });
    expect(result?.properties[0].published).toBe(false);
    const listing = { orgListings: { some: links } };
    expect(db.orgListing.findMany.mock.calls[0][0].where).toMatchObject(links);
    expect(db.orgListing.count.mock.calls[0][0].where).toEqual(db.orgListing.findMany.mock.calls[0][0].where);
    expect(db.maintenanceTicket.count.mock.calls[0][0].where).toMatchObject({ orgId: org.id, listing });
    expect(db.transaction.count.mock.calls[0][0].where).toEqual({ listing });
    expect(db.agreement.count.mock.calls[0][0].where).toEqual({ listing, type: 'rental', status: 'fully_signed' });
    expect(canManageTeam(await resolveWorkspaceContext(actor, org.id))).toBe(false);
  });

  it('never turns an empty snapshot into an organisation grant', async () => {
    db.orgMember.findUnique.mockResolvedValue({ ...grant, propertyIds: [], scope: 'current' });
    await workspaceOverview(actor, org.id);
    expect(db.orgListing.count.mock.calls[0][0].where.listingId).toEqual({ in: [] });
    expect(db.transaction.count.mock.calls[0][0].where.listing.orgListings.some.listingId).toEqual({ in: [] });
  });

  it.each([
    ['accountant', [], ['ledger']],
    ['maintenance', ['view_maintenance', 'view_payments'], ['tickets']],
    ['owner_view', ['view_owned_properties', 'view_payments'], ['total']],
    ['manager', ['view_leases'], ['leases']],
    ['manager', [], []],
  ] as const)('only reads granted records for %s with %j', async (role, permissions, expected) => {
    db.orgMember.findUnique.mockResolvedValue({ ...grant, role, permissions });
    const result = await workspaceOverview({ ...actor, role: 'tenant' }, org.id);
    expect(result?.canOpenEstate).toBe(false);
    expect(Object.entries(result!.metrics).filter(([, n]) => n !== null).map(([k]) => k)).toEqual(expected);
    const reads = { total: db.orgListing.findMany, tickets: db.maintenanceTicket.count, ledger: db.transaction.count, leases: db.agreement.count };
    for (const [key, fn] of Object.entries(reads)) expect(fn).toHaveBeenCalledTimes(Number(expected.some(item => item === key)));
  });

  it('recognizes ownership without a membership and respects a full operational grant', async () => {
    db.organisation.findUnique.mockResolvedValueOnce({ ...org, ownerId: actor.id });
    expect((await workspaceOverview(actor, org.id))?.seat).toBe('owner');
    expect(db.orgMember.findUnique).not.toHaveBeenCalled();
    db.orgMember.findUnique.mockResolvedValue({ ...grant, scope: 'future' });
    expect(canManageTeam(await resolveWorkspaceContext(actor, org.id))).toBe(true);
    db.orgMember.findUnique.mockResolvedValue({ ...grant, scope: 'future', permissions: ['view_leases'] });
    expect(canManageTeam(await resolveWorkspaceContext(actor, org.id))).toBe(false);
  });
});

describe('estate preference', () => {
  it('checks the current actor, membership and platform role before saving a session preference', async () => {
    session.user.mockResolvedValueOnce(null);
    expect(await saveEstateSelection(actor.id, org.id)).toBe(false);
    expect(await saveEstateSelection('bob', org.id)).toBe(false);
    session.user.mockResolvedValueOnce({ ...actor, role: 'tenant' });
    expect(await saveEstateSelection(actor.id, org.id)).toBe(false);
    expect(db.organisation.findUnique).not.toHaveBeenCalled();
    expect(await saveEstateSelection(actor.id, org.id)).toBe(true);
    expect(session.set).toHaveBeenCalledTimes(1);
    expect(session.set).toHaveBeenCalledWith('propati-estate', JSON.stringify([actor.id, org.id]),
      expect.objectContaining({ httpOnly: true, path: '/dashboard', sameSite: 'lax' }));
    await enterEstate(actor.id, org.id);
    expect(session.redirect).toHaveBeenCalledWith('/dashboard/estate-manager');
  });

  it('does not convert an accountant seat into estate command access', async () => {
    db.orgMember.findUnique.mockResolvedValue({ ...grant, role: 'accountant' });
    await enterEstate(actor.id, org.id);
    expect(session.redirect).toHaveBeenCalledWith('/dashboard/workspaces?unavailable=1');
    expect(session.set).not.toHaveBeenCalled();
    expect(canOpenEstateDashboard({ ...actor, role: 'agent' }, 'manager')).toBe(false);
  });

  it('never reuses another account’s selection or substitutes an estate for a revoked selection', () => {
    const first = { id: 'org_b' };
    const choices = [first, org];
    const saved = JSON.stringify([actor.id, org.id]);
    expect(estateSelection(actor.id, choices, saved).organization).toEqual(org);
    expect(estateSelection('bob', choices, saved).organization).toEqual(first);
    expect(estateSelection(actor.id, [first], saved)).toEqual({ organization: null, stale: true });
    expect(estateSelection(actor.id, choices, 'malformed').stale).toBe(true);
    expect(estateSelection(actor.id, [])).toEqual({ organization: null, stale: false });
    expect(workspaceHref(org.id)).toEqual('/dashboard/workspaces?orgId=org_a');
  });

  it.each(['', '../org', 'abc?x=1', '//elsewhere', 'a'.repeat(81)])('rejects invalid IDs %s', async id => {
    expect(validWorkspaceId(id)).toBe(false);
    expect(validWorkspaceId([id])).toBe(false);
    expect(await saveEstateSelection(actor.id, id)).toBe(false);
    expect(db.organisation.findUnique).not.toHaveBeenCalled();
  });
});
