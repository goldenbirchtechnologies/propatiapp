import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  withAuth: vi.fn(),
  findTenantFacilityLocation: vi.fn(),
  canViewMaintenanceTicket: vi.fn(),
  maintenanceFindUnique: vi.fn(),
  maintenanceFindMany: vi.fn(),
  maintenanceCount: vi.fn(),
  evidenceFindUnique: vi.fn(),
  evidenceCount: vi.fn(),
  incidentFindMany: vi.fn(),
  incidentCount: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.withAuth }));
vi.mock('@/lib/facility/access', () => ({ findTenantFacilityLocation: mocks.findTenantFacilityLocation }));
vi.mock('@/lib/facility/tickets', () => ({ canViewMaintenanceTicket: mocks.canViewMaintenanceTicket }));
vi.mock('@/lib/prisma', () => ({ prisma: {
  maintenanceTicket: { findUnique: mocks.maintenanceFindUnique, findMany: mocks.maintenanceFindMany, count: mocks.maintenanceCount },
  facilityEvidence: { findUnique: mocks.evidenceFindUnique, count: mocks.evidenceCount },
  facilityIncident: { findMany: mocks.incidentFindMany, count: mocks.incidentCount },
  $transaction: mocks.transaction,
} }));

import { POST as createMaintenance } from '@/app/api/maintenance/route';
import { GET as getMaintenanceDetail } from '@/app/api/maintenance/[id]/route';
import { POST as createIncident } from '@/app/api/facility/incidents/route';
import { GET as getEvidence } from '@/app/api/facility/evidence/[id]/route';

const tenant = { id: 'tenant-1', role: 'tenant', fullName: 'Tenant One' };
const post = (url: string, body: object) => new NextRequest(`http://localhost${url}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.withAuth.mockResolvedValue({ user: tenant });
  mocks.maintenanceFindUnique.mockResolvedValue(null);
  mocks.evidenceCount.mockResolvedValue(0);
});

describe('facility tenant isolation', () => {
  it('rejects a maintenance request for an unrelated listing before any write', async () => {
    mocks.findTenantFacilityLocation.mockResolvedValue(null);
    const response = await createMaintenance(post('/api/maintenance', {
      listingId: 'another-tenant-listing', title: 'Leaking kitchen tap',
      description: 'The kitchen tap has been leaking since yesterday.',
      category: 'plumbing', subcategory: 'plumbing', priority: 'medium',
    }));
    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('requires a registered location for incident reporting', async () => {
    mocks.findTenantFacilityLocation.mockResolvedValue(null);
    const response = await createIncident(post('/api/facility/incidents', {
      locationId: 'unrelated-unit', category: 'flooding',
      description: 'Serious flooding occurred in a different unit.',
      occurredAt: new Date(Date.now() - 60_000).toISOString(),
    }));
    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('does not expose another tenant’s maintenance detail', async () => {
    mocks.maintenanceFindUnique.mockResolvedValue({
      id: 'ticket-2', tenantId: 'tenant-2', raisedBy: 'tenant-2', assignedTo: null,
      listingId: 'listing-2', spaceId: null, unitId: null, orgId: null,
    });
    mocks.canViewMaintenanceTicket.mockResolvedValue(false);
    const response = await getMaintenanceDetail(new NextRequest('http://localhost/api/maintenance/ticket-2'), {
      params: Promise.resolve({ id: 'ticket-2' }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).data).toBeUndefined();
  });

  it('does not issue a signed evidence link to an unrelated user', async () => {
    mocks.evidenceFindUnique.mockResolvedValue({
      id: 'evidence-2', ownerId: 'tenant-2', deletedAt: null, ticket: null, incident: { tenantId: 'tenant-2' },
    });
    const response = await getEvidence(new NextRequest('http://localhost/api/facility/evidence/evidence-2'), {
      params: Promise.resolve({ id: 'evidence-2' }),
    });
    expect(response.status).toBe(403);
    expect(response.headers.get('location')).toBeNull();
  });
});
