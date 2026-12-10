import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  withAuth: vi.fn(),
  listingScope: vi.fn(),
  canAccess: vi.fn(),
  orgFindUnique: vi.fn(),
  orgListingFindUnique: vi.fn(),
  memberFindMany: vi.fn(),
  ticketFindMany: vi.fn(),
  ticketFindUnique: vi.fn(),
  ticketCount: vi.fn(),
  ticketCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.withAuth }));
vi.mock('@/lib/facility/org-access', () => ({
  orgMaintenanceListingScope: mocks.listingScope,
  canAccessOrgMaintenance: mocks.canAccess,
}));
vi.mock('@/lib/notification-service', () => ({ notificationService: { notifyUsersForEvent: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: {
  organisation: { findUnique: mocks.orgFindUnique },
  orgListing: { findUnique: mocks.orgListingFindUnique },
  orgMember: { findMany: mocks.memberFindMany },
  maintenanceTicket: {
    findMany: mocks.ticketFindMany, findUnique: mocks.ticketFindUnique,
    count: mocks.ticketCount, create: mocks.ticketCreate,
  },
  $transaction: mocks.transaction,
} }));

import { GET as listTickets, POST as createTicket } from '@/app/api/orgs/[id]/tickets/route';
import { GET as getTicket, PATCH as updateTicket, DELETE as deleteTicket } from '@/app/api/orgs/[id]/tickets/[ticketId]/route';

const user = { id: 'member-1', role: 'estate_manager' };
const listParams = { params: Promise.resolve({ id: 'org-1' }) };
const detailParams = { params: Promise.resolve({ id: 'org-1', ticketId: 'ticket-1' }) };
const request = (path: string, method = 'GET', body?: object) => new NextRequest(`http://localhost${path}`, {
  method,
  ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.withAuth.mockResolvedValue({ user });
  mocks.orgFindUnique.mockResolvedValue({ ownerId: 'owner-1' });
  mocks.listingScope.mockResolvedValue({ all: false, listingIds: ['listing-1'] });
  mocks.canAccess.mockResolvedValue(false);
  mocks.ticketFindMany.mockResolvedValue([]);
  mocks.ticketCount.mockResolvedValue(0);
  mocks.memberFindMany.mockResolvedValue([]);
  mocks.ticketFindUnique.mockResolvedValue({
    id: 'ticket-1', orgId: 'org-1', listingId: 'listing-2', tenantId: 'tenant-1',
    status: 'open', assignedTo: null, raisedBy: 'tenant-1',
  });
});

describe('legacy organisation ticket routes enforce maintenance scope', () => {
  it('limits the list query to a member’s assigned listings', async () => {
    const response = await listTickets(request('/api/orgs/org-1/tickets'), listParams);
    expect(response.status).toBe(200);
    expect(mocks.ticketFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ orgId: 'org-1', listingId: { in: ['listing-1'] } }),
    }));
  });

  it('does not let a listing filter override the member’s scope', async () => {
    const response = await listTickets(request('/api/orgs/org-1/tickets?listingId=listing-2'), listParams);
    expect(response.status).toBe(403);
    expect(mocks.ticketFindMany).not.toHaveBeenCalled();
  });

  it('rejects creation without property-specific create permission', async () => {
    mocks.orgListingFindUnique.mockResolvedValue({ orgId: 'org-1', listingId: 'listing-1' });
    const response = await createTicket(request('/api/orgs/org-1/tickets', 'POST', {
      listingId: 'listing-1', title: 'Leaking kitchen tap', category: 'plumbing', priority: 'medium',
    }), listParams);
    expect(response.status).toBe(403);
    expect(mocks.ticketCreate).not.toHaveBeenCalled();
  });

  it('records a reference and submission activity for an authorised org-created ticket', async () => {
    mocks.canAccess.mockResolvedValue(true);
    mocks.orgListingFindUnique.mockResolvedValue({ orgId: 'org-1', listingId: 'listing-1' });
    const create = vi.fn().mockResolvedValue({ id: 'ticket-2', listingId: 'listing-1', buildingId: null, listing: { title: 'Home' }, building: null });
    const activityCreate = vi.fn().mockResolvedValue({ id: 'activity-1' });
    mocks.transaction.mockImplementation(async (callback) => callback({
      maintenanceTicket: { create }, maintenanceActivity: { create: activityCreate }, notification: { create: vi.fn() },
    }));
    const response = await createTicket(request('/api/orgs/org-1/tickets', 'POST', {
      listingId: 'listing-1', title: 'Leaking kitchen tap', category: 'plumbing', priority: 'medium',
    }), listParams);
    expect(response.status).toBe(201);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ reference: expect.stringMatching(/^MNT-\d{4}-[A-F0-9]{12}$/) }) }));
    expect(activityCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ ticketId: 'ticket-2', actorId: 'member-1', kind: 'submitted' }) });
  });

  it('does not expose a ticket outside the member’s assigned listings', async () => {
    const response = await getTicket(request('/api/orgs/org-1/tickets/ticket-1'), detailParams);
    expect(response.status).toBe(403);
    expect((await response.json()).data).toBeUndefined();
  });

  it('rejects status changes without the matching permission', async () => {
    const response = await updateTicket(request('/api/orgs/org-1/tickets/ticket-1', 'PATCH', { status: 'assigned' }), detailParams);
    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('preserves ticket audit history even for a user who can resolve it', async () => {
    mocks.canAccess.mockResolvedValue(true);
    const response = await deleteTicket(request('/api/orgs/org-1/tickets/ticket-1', 'DELETE'), detailParams);
    expect(response.status).toBe(405);
  });
});
