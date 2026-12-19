import { NextRequest } from 'next/server';
import { Webhook } from 'svix';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  user: { upsert: vi.fn(), update: vi.fn() },
  wallet: { upsert: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/rate-limit', () => ({
  withRateLimit: async () => ({ success: true }), getRateLimitHeaders: () => ({}), webhookRateLimiter: {},
}));

const secret = 'whsec_' + Buffer.from('role-provisioning-test').toString('base64');
vi.stubEnv('CLERK_WEBHOOK_SECRET', secret);
afterAll(() => vi.unstubAllEnvs());

function event(type: string, role?: string) {
  const body = JSON.stringify({
    type, data: {
      id: 'clerk-id', public_metadata: { role }, unsafe_metadata: { role: 'agent' },
      email_addresses: [{ email_address: 'ada@example.com' }],
    },
  }, null, 2);
  const timestamp = new Date();
  return new NextRequest('http://localhost/api/webhook/clerk', {
    method: 'POST', body,
    headers: {
      'svix-id': 'event-1',
      'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
      'svix-signature': new Webhook(secret).sign('event-1', timestamp, body),
    },
  });
}

describe.each([
  ['primary', () => import('@/app/api/webhook/clerk/route')],
  ['compatibility', () => import('@/app/api/auth/clerk-webhook/route')],
] as const)('%s Clerk webhook', (_, load) => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.user.upsert.mockResolvedValue({ id: 'account', email: 'ada@example.com' });
    db.user.update.mockResolvedValue({ id: 'account' });
  });

  it.each([[undefined, 'tenant'], ['admin', 'tenant'], ['estate_manager', 'estate_manager']])(
    'uses only a customer role from public metadata (%s) at creation and preserves the stored role on replay',
    async (role, expected) => {
      const { POST } = await load();
      expect((await POST(event('user.created', role))).status).toBe(200);
      const { create, update } = db.user.upsert.mock.calls[0][0];
      expect(create.role).toBe(expected);
      expect(update).not.toHaveProperty('role');
    },
  );

  it('never resyncs roles and resolves deleted accounts by Clerk ID', async () => {
    const { POST } = await load();
    expect((await POST(event('user.updated', 'admin'))).status).toBe(200);
    expect(db.user.update.mock.calls[0][0].data).not.toHaveProperty('role');
    expect((await POST(event('user.deleted'))).status).toBe(200);
    expect(db.user.update.mock.calls[1][0]).toMatchObject({
      where: { clerkId: 'clerk-id' }, data: { isActive: false },
    });
  });
});
