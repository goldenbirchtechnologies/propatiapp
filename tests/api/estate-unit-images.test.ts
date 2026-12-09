import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), access: vi.fn(), unit: { findFirst: vi.fn() }, unitImage: { create: vi.fn() } }));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrgPropertyAccess: mocks.access }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks }));
import { POST } from '@/app/api/orgs/[id]/units/[unitId]/images/route';
function send(url: string) { return POST(new NextRequest('http://localhost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }), { params: Promise.resolve({ id: 'org', unitId: 'unit' }) }); }
beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ user: { id: 'user', role: 'estate_manager' } }); mocks.access.mockResolvedValue({ allowed: true }); mocks.unit.findFirst.mockResolvedValue({ id: 'unit', _count: { images: 0 } }); mocks.unitImage.create.mockResolvedValue({ id: 'image' }); });
describe('unit photo attachment', () => {
  it('rejects arbitrary remote images', async () => { const result = await send('https://example.com/image.jpg'); expect(result.status).toBe(400); expect(mocks.unitImage.create).not.toHaveBeenCalled(); });
  it('links an organisation upload to the first photo slot', async () => { const result = await send('/uploads/estate-manager/org/buildings/550e8400-e29b-41d4-a716-446655440000.jpg'); expect(result.status).toBe(201); expect(mocks.unitImage.create).toHaveBeenCalledWith({ data: { unitId: 'unit', url: '/uploads/estate-manager/org/buildings/550e8400-e29b-41d4-a716-446655440000.jpg', publicId: undefined, isCover: true, sortOrder: 0 } }); });
});
