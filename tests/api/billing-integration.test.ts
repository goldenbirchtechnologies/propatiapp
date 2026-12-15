import { it, describe, expect, vi, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { paystack } from '@/lib/paystack';
import {
  usage,
  change,
  effectivePlan,
  verifyBill,
  checkout,
  billingSweep,
  verifiedTenantIds,
} from '@/lib/billing';
import { randomUUID } from 'node:crypto';
import { plans } from '@/lib/plans';

// Run only on an isolated, migrated database.
vi.unmock('@/lib/prisma');
vi.unmock('@/lib/paystack');
vi.hoisted(() => {
  if (process.env.BILLING_TEST_DB === 'local')
    vi.stubEnv('DATABASE_URL', 'postgresql://qa@127.0.0.1:55486/postgres');
});
const enabled =
  process.env.BILLING_TEST_DB === 'local' &&
  /^postgresql:\/\/qa@127\.0\.0\.1:55486\/postgres$/.test(process.env.DATABASE_URL || '');
describe.skipIf(!enabled)('Postgres billing', () => {
  afterAll(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await prisma.$disconnect();
  });
  it('matches the catalogue, enforces all free quotas and unlocks paid access exactly once', async () => {
    vi.stubEnv('PAYSTACK_SECRET_KEY', 'sk_test_00000000000000000000');
    vi.stubEnv('ENCRYPTION_KEY', '0'.repeat(32));
    vi.stubEnv('BILLING_VAT_ENABLED', 'true');
    for (const [plan, p] of Object.entries(plans)) {
      const id = randomUUID();
      const user = await prisma.user.create({
        data: {
          id,
          role: p.role as 'agent',
          clerkId: id,
          fullName: 'Billing Test',
          email: id + '@example.test',
          idVerified: true,
        },
      });
      if (p.monthly)
        await prisma.billingAccount.create({
          data: {
            userId: id,
            plan,
            cadence: 'monthly',
            start: new Date(),
            end: new Date(Date.now() + 86400000),
          },
        });
      const [limits] = await prisma.$queryRaw<
        { data: unknown }[]
      >`select billing_limits(${id}) as data`;
      expect(limits.data).toEqual(p.limits);
      expect(Object.keys(await usage(id)).sort()).toEqual(Object.keys(p.limits).sort());
      if (plan === 'TENANT_FREE') {
        await prisma.savedSearch.createMany({
          data: Array.from({ length: 5 }, (_, i) => ({
            name: 'Area',
            userId: id,
            url: '/search?q=' + i,
          })),
        });
        await expect(
          prisma.savedSearch.create({ data: { userId: id, name: 'Extra', url: '/search' } }),
        ).rejects.toThrow(/PLAN_LIMIT:searches/);
      }
      if (plan === 'TENANT_VERIFIED') {
        await prisma.billingAccount.update({ where: { userId: id }, data: { cadence: 'once' } });
        expect((await verifiedTenantIds([id])).has(id)).toBe(true);
        await prisma.user.update({ where: { id }, data: { idVerified: false } });
        expect((await verifiedTenantIds([id])).has(id)).toBe(false);
        expect(await effectivePlan(id)).toBe('TENANT_FREE');
        const [free] = await prisma.$queryRaw<
          { data: unknown }[]
        >`select billing_limits(${id}) as data`;
        expect(free.data).toEqual(plans.TENANT_FREE.limits);
      }
      if (plan === 'LANDLORD_FREE') {
        const data = {
          ownerId: id,
          name: 'Test',
          category: 'residential' as const,
          subtype: 'flat',
          address: '1 Street',
          city: 'Lagos',
          state: 'Lagos',
          onboardingStatus: 'submitted' as const,
        };
        const writes = await Promise.allSettled(
          [1, 2, 3].map(() => prisma.property.create({ data })),
        );
        expect(writes.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
        const listing = {
          ownerId: id,
          title: 'Test flat',
          listingType: 'rent' as const,
          address: '1 Street',
          area: 'Ikeja',
          price: 500000,
        };
        await prisma.listing.createMany({ data: Array.from({ length: 5 }, () => listing) });
        await expect(prisma.listing.create({ data: listing })).rejects.toThrow(
          /PLAN_LIMIT:drafts:5/,
        );
        const drafts = await prisma.listing.findMany({ where: { ownerId: id } });
        const publish = (index: number) =>
          prisma.listing.update({
            where: { id: drafts[index].id },
            data: { status: 'active' },
          });
        await publish(0);
        await publish(1);
        await expect(publish(2)).rejects.toThrow(/PLAN_LIMIT:listings:2/);
        expect(await usage(id)).toMatchObject({ drafts: 3, listings: 2, properties: 2 });
        await change(user, 'trial', 'LANDLORD_PRO', 'monthly');
        await publish(2);
        expect(await usage(id)).toMatchObject({ drafts: 2, listings: 3 });
        await prisma.property.create({ data });
        await expect(change(user, 'trial', 'LANDLORD_PRO', 'monthly')).rejects.toThrow();
        vi.spyOn(paystack, 'initializePayment').mockImplementation(async ({ reference }) => ({
          status: true,
          message: '',
          data: {
            reference,
            authorization_url: 'https://checkout.paystack.com/example',
            access_code: 'x',
          },
        }));
        await expect(checkout(user, 'LANDLORD_PRO', 'monthly', true, 0, 500000)).rejects.toThrow(
          /price changed/,
        );
        await checkout(user, 'LANDLORD_PRO', 'monthly', true, 0, 537500);
        const invoice = await prisma.billingInvoice.findFirstOrThrow({ where: { userId: id } });
        expect(invoice.amount + invoice.vat).toEqual(537500);
        expect(
          (await prisma.billingAccount.findUniqueOrThrow({ where: { userId: id } })).cadence,
        ).toBe('trial');
        const response = {
          status: true,
          data: {
            reference: invoice.reference,
            id: Math.floor(Math.random() * 1e10),
            domain: 'test',
            customer: { email: user.email, customer_code: 'test' },
            authorization: { reusable: true, authorization_code: 'example' },
            status: 'success',
            currency: 'NGN',
            amount: 500000,
          },
        };
        vi.spyOn(paystack, 'verifyPayment').mockResolvedValue(
          response as unknown as Awaited<ReturnType<typeof paystack.verifyPayment>>,
        );
        await expect(verifyBill(invoice.reference)).rejects.toThrow(/mismatch/);
        response.data.amount = 537500;
        await Promise.all([verifyBill(invoice.reference), verifyBill(invoice.reference)]);
        expect(await prisma.notification.count({ where: { userId: id } })).toBe(1);
        expect(await effectivePlan(id)).toBe('LANDLORD_PRO');
        await change(user, 'cancel', '', '');
        const a = await prisma.billingAccount.findUniqueOrThrow({ where: { userId: id } });
        expect(a.autoRenew).toBe(false);
        expect(a.authorization).not.toBe('example');
        expect(await effectivePlan(id)).toBe('LANDLORD_PRO');
        await change(user, 'schedule', 'LANDLORD_PORTFOLIO', 'annual');
        await prisma.billingInvoice.update({
          where: { reference: invoice.reference },
          data: { createdAt: new Date(Date.now() - 86400000) },
        });
        await prisma.billingAccount.update({
          where: { userId: id },
          data: { end: new Date(Date.now() - 1000) },
        });
        const debit = vi.fn(async (_: string, init: { body: string }) => {
          const payload = JSON.parse(init.body);
          expect(payload.authorization_code).toBe('example');
          expect(payload.amount).toBe(16447500);
          Object.assign(response.data, {
            amount: payload.amount,
            reference: payload.reference,
            id: response.data.id + 1,
          });
          return new Response('{}');
        });
        vi.stubGlobal('fetch', debit);
        await Promise.all([billingSweep(), billingSweep()]);
        expect(debit).toHaveBeenCalledTimes(1);
        expect(await effectivePlan(id)).toBe('LANDLORD_PORTFOLIO');
        expect(await prisma.billingInvoice.count({ where: { userId: id, status: 'paid' } })).toBe(
          2,
        );
      }
    }
  }, 30000);

  it('starts delayed checkout at settlement and reconciles an uncertain renewal without a second debit', async () => {
    vi.stubEnv('PAYSTACK_SECRET_KEY', 'sk_test_00000000000000000000');
    vi.stubEnv('ENCRYPTION_KEY', '0'.repeat(32));
    vi.stubEnv('BILLING_VAT_ENABLED', 'false');
    const id = randomUUID();
    const user = await prisma.user.create({
      data: { id, role: 'agent', clerkId: id, fullName: 'Billing QA', email: id + '@example.test' },
    });
    vi.spyOn(paystack, 'initializePayment').mockImplementation(async ({ reference }) => ({
      status: true,
      message: '',
      data: { reference, authorization_url: 'https://checkout.paystack.com/qa', access_code: 'qa' },
    }));
    await checkout(user, 'AGENT_PRO', 'monthly', true, 0, 350000);
    const row = await prisma.billingInvoice.findFirstOrThrow({ where: { userId: id } });
    const paid = new Date();
    await prisma.billingInvoice.update({
      where: { reference: row.reference },
      data: {
        start: new Date(+paid - 86400000),
        createdAt: new Date(+paid - 86400000),
      },
    });
    const transaction = {
      status: true,
      data: {
        status: 'success',
        amount: 350000,
        currency: 'NGN',
        domain: 'test',
        reference: row.reference,
        paid_at: paid.toISOString(),
        customer: { email: user.email, customer_code: 'qa' },
        id: Math.floor(Math.random() * 1e10),
        authorization: { reusable: true, authorization_code: 'card' },
      },
    };
    const verify = vi
      .spyOn(paystack, 'verifyPayment')
      .mockResolvedValue(
        transaction as unknown as Awaited<ReturnType<typeof paystack.verifyPayment>>,
      );
    verify.mockClear();
    await expect(verifyBill(row.reference, 'other-user')).rejects.toThrow(/Unknown/);
    expect(verify).not.toHaveBeenCalled();
    expect(await verifyBill(row.reference, id)).toBe('paid');
    const account = await prisma.billingAccount.findUniqueOrThrow({ where: { userId: id } });
    expect(account.start).toEqual(paid);
    await prisma.billingAccount.update({
      where: { userId: id },
      data: { end: new Date(Date.now() - 500) },
    });
    const debit = vi.fn(async () => {
      throw new Error('timeout');
    });
    vi.stubGlobal('fetch', debit);
    await billingSweep();
    const pending = await prisma.billingInvoice.findFirstOrThrow({
      where: { userId: id, status: 'pending' },
    });
    Object.assign(transaction.data, {
      reference: pending.reference,
      status: 'pending',
      id: transaction.data.id + 1,
    });
    await billingSweep();
    expect(debit).toHaveBeenCalledTimes(1);
    expect(await effectivePlan(id)).toBe('AGENT_PRO');
    transaction.data.status = 'failed';
    await billingSweep();
    expect(
      await prisma.billingInvoice.findUnique({ where: { reference: pending.reference } }),
    ).toMatchObject({ status: 'failed' });
    expect(debit).toHaveBeenCalledTimes(1);
    await prisma.billingAccount.update({
      where: { userId: id },
      data: { end: new Date(Date.now() - 8 * 86400000) },
    });
    await billingSweep();
    expect(await effectivePlan(id)).toBe('AGENT_FREE');
    expect(await prisma.billingAccount.findUnique({ where: { userId: id } })).toMatchObject({
      autoRenew: false,
      cadence: 'expired',
      authorization: null,
    });
  }, 30000);
});
