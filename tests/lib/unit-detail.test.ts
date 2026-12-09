import { describe, expect, it } from 'vitest';
import { occupancyLabel, marketplaceLabel, tenancyStatus, csvCell } from '@/lib/unit-detail';
describe('unit detail states', () => {
  it('distinguishes operational occupancy from publication', () => { expect(occupancyLabel({ status: 'AVAILABLE', occupancy: 'VACANT', occupancyState: 'reserved' })).toBe('Reserved'); expect(occupancyLabel({ status: 'MAINTENANCE', occupancy: 'VACANT', occupancyState: 'vacant' })).toBe('Under maintenance'); expect(marketplaceLabel([{ status: 'active' }, { status: 'draft' }])).toBe('Published'); expect(marketplaceLabel([{ status: 'suspended' }])).toBe('Unpublished'); expect(marketplaceLabel([])).toBe('Not listed'); });
  it('does not label unsigned or future agreements as active tenancies', () => { const now = new Date('2026-06-01'); expect(tenancyStatus({ status: 'draft', startDate: '2026-01-01', endDate: '2027-01-01' }, now)).toBe('pending'); expect(tenancyStatus({ status: 'fully_signed', startDate: '2026-07-01', endDate: '2027-01-01' }, now)).toBe('upcoming'); expect(tenancyStatus({ status: 'fully_signed', startDate: '2025-01-01', endDate: '2026-01-01' }, now)).toBe('ended'); });
  it('escapes embedded quotes and formula prefixes in exports', () => { expect(csvCell('Ada "A"')).toBe('"Ada ""A"""'); expect(csvCell('  =1+1')).toBe('"\'  =1+1"'); expect(csvCell(0)).toBe('"0"'); });
});
