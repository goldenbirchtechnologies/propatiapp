import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { describe, it, expect, vi, afterAll } from 'vitest';
import type { UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { POST as subscribe, GET as summary } from '@/app/api/subscriptions/route';
import { PATCH as updateListing } from '@/app/api/listings/[id]/route';
import { POST as addUnit } from '@/app/api/orgs/[id]/units/route';
import { POST as addOrganization } from '@/app/api/orgs/route';
import { POST as addProperty } from '@/app/api/properties/route';
import { POST as createListing } from '@/app/api/listings/route';

// These route tests use real Prisma and PostgreSQL triggers on the disposable local database.
// The only session input is a fixture Clerk id. No payment or identity provider is contacted.
vi.unmock('@/lib/prisma');
const session = vi.hoisted(() => {
  if (process.env.BILLING_TEST_DB === 'local')
    vi.stubEnv('DATABASE_URL', 'postgresql://qa@127.0.0.1:55486/postgres');
  return { clerkId: '' };
});
vi.mock('@/lib/auth-bypass', () => ({
  isAuthBypassEnabled: () => false,
  resolveAuthUserId: async () => session.clerkId,
}));
const local =
  process.env.BILLING_TEST_DB === 'local' &&
  process.env.DATABASE_URL === 'postgresql://qa@127.0.0.1:55486/postgres';
async function actor(role: UserRole) {
  session.clerkId = randomUUID();
  return prisma.user.create({
    data: {
      role,
      clerkId: session.clerkId,
      fullName: 'Ayo Sandbox',
      email: session.clerkId + '@example.test',
    },
  });
}
const request = (body: object, method = 'POST') =>
  new NextRequest('http://localhost/api/subscriptions', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const current = async () =>
  (await summary(new NextRequest('http://localhost/api/subscriptions'))).json();
const trial = (plan: string) => subscribe(request({ action: 'trial', plan }));
async function gated(res: Response) {
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ code: 'FEATURE_GATED', upgrade: '/subscription' });
}

describe.skipIf(!local)('Subscription routes by role', () => {
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });
  it('publishes the existing draft after upgrading without retrying a blocked write', async () => {
    await actor('landlord');
    const data = {
      title: 'Garden flat in Ikeja',
      description: 'A bright flat with a courtyard and parking space.',
      listingType: 'rent',
      propertyType: 'apartment',
      address: '21 Palm Avenue',
      area: 'Ikeja',
      price: 500000,
      pricePeriod: 'year',
    };
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await createListing(request(data));
      expect(r.status).toBe(201);
      ids.push((await r.json()).id);
    }
    const publish = (id: string) =>
      updateListing(request({ status: 'active' }, 'PATCH'), { params: Promise.resolve({ id }) });
    for (const id of ids.slice(0, 2)) expect((await publish(id)).status).toBe(200);
    const writes = vi.spyOn(prisma.listing, 'update');
    try {
      await gated(await publish(ids[2]));
      expect(writes).toHaveBeenCalledTimes(1);
    } finally {
      writes.mockRestore();
    }
    expect((await current()).counts).toMatchObject({ listings: 2, drafts: 1 });
    expect((await trial('LANDLORD_PRO')).status).toBe(200);
    expect((await publish(ids[2])).status).toBe(200);
    expect((await current()).counts).toMatchObject({ listings: 3, drafts: 0 });
  });
  it('gates estate and unit creation, syncs upgrades and retains inventory after expiry', async () => {
    const owner = await actor('estate_manager');
    const org = async (name: string) => addOrganization(request({ name }));
    const first = (await (await org('Garden Court')).json()).data;
    const building = await prisma.building.create({
      data: { organizationId: first.id, name: 'West', reference: randomUUID(), createdById: owner.id },
    });
    await prisma.unit.createMany({
      data: Array.from({ length: 15 }, (_, i) => ({
        organizationId: first.id,
        buildingId: building.id,
        unitNumber: 'W' + i,
        type: 'apartment' as const,
        listingType: 'rent' as const,
        rent: 800000,
        bedrooms: 1,
        bathrooms: 1,
      })),
    });
    const unit = () =>
      addUnit(
        request({ buildingId: building.id, unitNumber: 'Extra', bedrooms: 1, bathrooms: 1 }),
        { params: Promise.resolve({ id: first.id }) },
      );
    await gated(await org('Garden East'));
    await gated(await unit());
    expect((await trial('ESTATE_STARTER')).status).toBe(200);
    expect((await org('Garden East')).status).toBe(201);
    expect((await unit()).status).toBe(201);
    await prisma.billingAccount.update({
      where: { userId: owner.id },
      data: { end: new Date(Date.now() - 60000) },
    });
    const d = await current();
    expect(d.current).toBe('ESTATE_FREE');
    expect(d.counts).toMatchObject({ estates: 2, units: 16 });
    expect((await trial('ESTATE_STARTER')).status).toBe(400);
    await gated(await org('Third Court'));
  });
  it('keeps agent publishing permission separate from a higher plan', async () => {
    const agent = await actor('agent');
    const lead = { agentId: agent.id, name: 'Renter' };
    await prisma.agentLead.createMany({ data: Array.from({ length: 30 }, () => lead) });
    await expect(prisma.agentLead.create({ data: lead })).rejects.toThrow(/PLAN_LIMIT:leads:30/);
    expect((await trial('AGENT_PRO')).status).toBe(200);
    await prisma.agentLead.create({ data: lead });
    expect((await current()).counts.leads).toBe(31);
    expect((await createListing(request({}))).status).toBe(403);
    expect((await addProperty(request({}))).status).toBe(403);
  });
  it('limits tenant searches and refuses recurring and cross-role plans', async () => {
    await actor('tenant');
    const save = (n: number) =>
      subscribe(request({ action: 'save', name: 'Ikeja', url: '/properties?q=' + n }));
    for (let i = 0; i < 5; i++) expect((await save(i)).status).toBe(200);
    await gated(await save(5));
    for (const plan of ['LANDLORD_PRO', 'TENANT_VERIFIED']) {
      expect((await subscribe(request({ action: 'quote', plan, cadence: 'monthly' }))).status).toBe(
        400,
      );
    }
    expect((await addProperty(request({}))).status).toBe(403);
  });
  it('allows admin reporting and rejects checkout', async () => {
    await actor('admin');
    expect((await current()).totals).toBeInstanceOf(Array);
    expect((await subscribe(request({ action: 'checkout', plan: 'AGENT_PRO' }))).status).toBe(403);
  });
});
