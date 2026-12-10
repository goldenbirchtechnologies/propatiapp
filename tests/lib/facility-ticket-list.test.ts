import { describe, expect, it } from 'vitest';
import { tenantTicketWhere, ticketOrderBy } from '@/lib/facility/ticket-list';

describe('tenant maintenance list query', () => {
  it('combines independent filters under the tenant boundary', () => {
    const params = new URLSearchParams({
      q: 'leak', property: 'Harbour House', unit: 'A-2', category: 'plumbing',
      priority: 'high', status: 'progress', contractor: 'Assigned Agent', target: 'overdue',
    });
    const where = tenantTicketWhere('tenant-1', params);
    const filters = where.AND as Record<string, unknown>[];
    expect(filters[0]).toEqual({ tenantId: 'tenant-1' });
    expect(filters).toContainEqual({ priority: 'high' });
    expect(filters).toContainEqual({ status: { in: ['assigned', 'in_progress'] } });
    expect(filters).toContainEqual({ resolutionDueAt: { lt: expect.any(Date) }, resolvedAt: null });
    expect(filters).toContainEqual({ assignedToUser: { fullName: 'Assigned Agent' } });
    expect(filters.filter((filter) => 'OR' in filter)).toHaveLength(4);
  });

  it('accepts a legacy cleaning category and keeps the resolved summary group distinct', () => {
    const where = tenantTicketWhere('tenant-1', new URLSearchParams({ category: 'cleaning', status: 'resolved' }));
    expect(where.AND).toContainEqual({ OR: [
      { subcategory: 'cleaning' }, { subcategory: null, category: 'cleaning' },
    ] });
    expect(where.AND).toContainEqual({ status: { in: ['closed'] } });
  });

  it('sorts urgent priority before routine priority', () => {
    expect(ticketOrderBy('priority')[0]).toEqual({ priority: 'desc' });
  });
});
