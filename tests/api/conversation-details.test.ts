import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  conversation: { findUnique: vi.fn() },
  user: { findMany: vi.fn() },
  agreement: { findFirst: vi.fn() },
  application: { findFirst: vi.fn() },
  maintenanceTicket: { findFirst: vi.fn() },
  inspectionBooking: { findFirst: vi.fn() },
  message: { findMany: vi.fn() },
}));
const access = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api-auth', () => ({
  withAuth: () => ({ user: { id: 'tenant', role: 'tenant' } }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/conversation-access', () => ({
  canAccessConversation: access,
  parseConversationParticipants: () => [],
}));

import { GET } from '@/app/api/conversations/[id]/details/route';

function load() {
  return GET(new NextRequest('http://localhost/api/conversations/chat/details'), {
    params: Promise.resolve({ id: 'chat' }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  access.mockResolvedValue(true);
  db.conversation.findUnique.mockResolvedValue({
    id: 'chat', listingId: 'home', tenantId: 'tenant', landlordId: 'owner',
    listing: { id: 'home', title: 'Palm Villa', price: 4800000 },
  });
  db.user.findMany.mockResolvedValue([
    { id: 'owner', role: 'landlord', email: 'owner@example.org', phone: '+2341234567890' },
  ]);
  db.message.findMany.mockResolvedValue([]);
  db.agreement.findFirst.mockResolvedValue(null);
  db.application.findFirst.mockResolvedValue(null);
  db.inspectionBooking.findFirst.mockResolvedValue(null);
  db.maintenanceTicket.findFirst.mockResolvedValue(null);
});

describe('conversation details', () => {
  it('distinguishes absent records from lookup failures and keeps contact data masked', async () => {
    const response = await load();
    const { data } = await response.json();
    expect(response.status).toBe(200);
    expect(data.unavailable).toEqual([]);
    expect(data.tenancy).toBeNull();
    expect(data.contacts[0].email).toBe('o***@example.org');
    expect(data.contacts[0].phone).toBe('+234********90');
  });

  it('keeps a linked maintenance request without treating a preferred time as a booking', async () => {
    db.maintenanceTicket.findFirst.mockResolvedValue({
      id: 'repair', title: 'Window repair', status: 'open', preferredAppointmentAt: '2026-12-14T09:00:00Z',
    });
    const { data } = await (await load()).json();
    expect(data.unavailable).toEqual([]);
    expect(data.relatedRecords[0].id).toBe('repair');
    expect(data.dates.maintenanceAppointmentAt).toBeNull();
  });

  it('keeps available records and attachment access when an optional lookup fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      db.maintenanceTicket.findFirst.mockRejectedValueOnce(new Error('not available'));
      db.application.findFirst.mockResolvedValue({ id: 'app', status: 'pending' });
      db.message.findMany.mockResolvedValue([{
        id: 'file', attachmentUrl: 'private:cloudinary:secret', content: 'Lease', sender: { fullName: 'Owner' },
      }]);
      const response = await load();
      const { data } = await response.json();
      expect(response.status).toBe(200);
      expect(data.unavailable).toEqual(['maintenance']);
      expect(data.listing.title).toBe('Palm Villa');
      expect(data.relatedRecords[0].id).toBe('app');
      expect(data.sharedFiles[0].attachmentUrl).toBe('/api/conversations/chat/attachments/file');
      expect((await (await load()).json()).data.unavailable).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });

  it('checks access before looking up any related records', async () => {
    access.mockResolvedValue(false);
    const response = await load();
    expect(response.status).toBe(403);
    expect(db.user.findMany).not.toHaveBeenCalled();
    expect(db.message.findMany).not.toHaveBeenCalled();
    expect(db.agreement.findFirst).not.toHaveBeenCalled();
  });
});
