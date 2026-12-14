import { describe, expect, it, vi } from 'vitest';
import { loadAgentEstate, loadAgentPortfolio } from '@/lib/agent-workspace';

const db = vi.hoisted(() => ({
  agentAssignment: { findMany: vi.fn() },
  agentPropertyAssignment: { findMany: vi.fn(), findFirst: vi.fn() },
  listing: { findMany: vi.fn() },
  inspectionBooking: { count: vi.fn() },
  application: { count: vi.fn() },
}));

vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('react', () => ({ cache: (fn: unknown) => fn }));

const timestamp = new Date('2026-11-10T12:00:00Z');
const listing = {
  id: 'listing-1',
  propertyId: 'property-1',
  price: { toString: () => '850000.50' },
  status: 'active',
  _count: { inspectionBookings: 2 },
  createdAt: timestamp,
  updatedAt: timestamp,
};
const mandate = {
  id: 'assignment',
  status: 'active',
  permissions: ['view_property'],
  unitIds: ['a'],
  createdAt: timestamp,
  property: {
    id: 'property-1',
    photos: [],
    listings: [listing],
    spaces: [
      { id: 'a', listings: [listing], operationalStatus: 'occupied' },
      { id: 'b', listings: [], operationalStatus: 'available' },
      { id: 'c', listings: [], operationalStatus: 'available' },
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
  },
};

describe('agent portfolio and unit summaries', () => {
  it('counts shared property, space and listing assignments only once', async () => {
    db.agentPropertyAssignment.findMany.mockResolvedValue([mandate]);
    db.agentAssignment.findMany.mockResolvedValue([{ listing, permissions: [] }]);
    const portfolio = await loadAgentPortfolio('agent-1');
    expect(portfolio).toHaveLength(1);
    expect(portfolio[0]).toMatchObject({
      id: 'property-1',
      unitCount: 3,
      occupiedUnitCount: 1,
      vacantUnitCount: 2,
      restrictedUnitCount: 2,
      listedUnitCount: 1,
      activeListingCount: 1,
      pendingInspectionCount: 2,
    });
    expect(db.agentPropertyAssignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ agentId: 'agent-1', status: 'active' }),
      })
    );
  });

  it('treats an empty unit scope as all units in a listing mandate', async () => {
    db.agentPropertyAssignment.findMany.mockResolvedValue([]);
    db.agentAssignment.findMany.mockResolvedValue([
      {
        listing: { ...listing, units: [{ id: 'a', occupancy: 'VACANT', isListed: false }] },
        unitIds: [],
      },
    ]);
    const [row] = await loadAgentPortfolio('agent-1');
    expect(row).toMatchObject({ unitCount: 1, restrictedUnitCount: 0, vacantUnitCount: 1 });
  });

  it('preserves decimal rent and distinguishes scope from edit permission', async () => {
    db.agentPropertyAssignment.findFirst.mockResolvedValue(mandate);
    db.listing.findMany.mockResolvedValue([listing]);
    db.inspectionBooking.count.mockResolvedValue(2);
    db.application.count.mockResolvedValue(0);
    const estate = await loadAgentEstate('agent-1', 'property-1');
    expect(estate?.units[0]).toMatchObject({ rent: 850000.5, managed: true });
    expect(estate?.units[1].managed).toBe(false);
    expect(estate?.permissions.can('manage_units')).toBe(false);
  });
});
