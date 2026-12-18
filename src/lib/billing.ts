import { randomBytes } from 'crypto';
import type { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { paystack } from '@/lib/paystack';
import { encryptSensitiveValue, decryptSensitiveValue } from '@/lib/encryption';
import { getAppUrl } from '@/lib/urls';
import {
  plans,
  currentPlan,
  rolePlans,
  day,
  periodEnd,
  quote,
  BillingError,
  money,
  labels,
} from './plans';

type Actor = { id: string; role: UserRole; email: string };
type Tx = Prisma.TransactionClient;
export async function usage(id: string, db: Tx = prisma) {
  const rows = await db.$queryRaw<
    { metric: string; count: number }[]
  >`SELECT metric,billing_usage(${id},metric) AS count FROM jsonb_object_keys(billing_limits(${id})) metric`;
  const result = Object.fromEntries(rows.map((r) => [r.metric, r.count])) as Record<string, number>;

  // The tenant-facing "saved properties" action uses saved_listings, while
  // the original billing function only counted saved_searches. Keep the
  // application view correct even before the follow-up SQL migration is
  // applied; the migration adds the matching database trigger backstop.
  if (result.searches !== undefined) {
    const [savedSearches, savedListings] = await Promise.all([
      db.savedSearch.count({ where: { userId: id } }),
      db.savedListing.count({ where: { userId: id } }),
    ]);
    result.searches = savedSearches + savedListings;
  }

  return result;
}
export async function effectivePlan(userId: string, db: Tx = prisma) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { role: true, ninVerified: true, idVerified: true },
  });
  const a = await db.billingAccount.findUnique({ where: { userId } });
  return currentPlan(user.role, a, user.ninVerified || user.idVerified);
}
export async function syncPortfolio(tx: Tx, userId: string, plan: string) {
  if (plans[plan]?.role !== 'estate_manager') return;
  const limits = plans[plan].limits;
  await tx.organisation.updateMany({
    where: { ownerId: userId },
    data: {
      planTier:
        plan === 'ESTATE_FREE'
          ? 'free'
          : plan === 'ESTATE_STARTER'
            ? 'starter'
            : plan === 'ESTATE_GROWTH'
              ? 'growth'
              : 'enterprise',
      maxUnits: limits.units,
      maxSeats: limits.seats,
    },
  });
}
async function lock(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId} FOR UPDATE`;
  return tx.billingAccount.findUnique({ where: { userId } });
}
const clearSchedule = { nextPlan: null, nextCadence: null };
export async function change(user: Actor, action: string, id: string, cadence: string) {
  return prisma.$transaction(async (tx) => {
    const userId = user.id;
    const a = await lock(tx, userId);
    const ids = rolePlans(user.role);
    const now = new Date();
    if (!ids.length || user.role === 'tenant')
      throw new BillingError('This account does not use recurring plans.');
    if (await tx.billingInvoice.findFirst({ where: { userId, status: 'pending' } }))
      throw new BillingError('Finish or close the pending checkout first.');
    if (action === 'trial') {
      if (a || id !== ids[1]) throw new BillingError('Trial unavailable.');
      await tx.billingAccount.create({
        data: {
          userId,
          plan: id,
          cadence: 'trial',
          start: now,
          end: new Date(+now + 14 * day),
          trialUsed: true,
        },
      });
      await syncPortfolio(tx, userId, id);
      return;
    }
    if (!a || a.cadence === 'trial' || !ids.includes(a.plan))
      throw new BillingError('No paid subscription.');
    if (action === 'cancel') {
      await tx.billingAccount.update({
        where: { userId },
        data: { autoRenew: false, ...clearSchedule, revision: { increment: 1 } },
      });
      return;
    }
    if (
      !a.authorization ||
      a.end <= now ||
      !ids.includes(id) ||
      !plans[id].monthly ||
      !['monthly', 'annual'].includes(cadence)
    )
      throw new BillingError('A current subscription with a reusable card is required.');
    const counts = await usage(userId, tx);
    for (const [k, v] of Object.entries(plans[id].limits))
      if (counts[k] > v)
        throw new BillingError('Reduce ' + labels[k] + ' to ' + v + ' before switching.');
    await tx.billingAccount.update({
      where: { userId },
      data: { autoRenew: true, nextPlan: id, nextCadence: cadence, revision: { increment: 1 } },
    });
  });
}

function configured() {
  if (!/^sk_(test|live)_[A-Za-z0-9]{16,}$/.test(process.env.PAYSTACK_SECRET_KEY || ''))
    throw new BillingError('Paystack billing is unavailable.');
}
async function openInvoice(
  user: Actor,
  id: string,
  cadence: string,
  recurring: boolean,
  renewal = false,
  expectedRevision?: number,
  maximum?: number,
) {
  configured();
  if (recurring) encryptSensitiveValue('check');
  return prisma.$transaction(async (tx) => {
    const userId = user.id;
    const a = await lock(tx, userId);
    if ((a?.revision ?? 0) !== expectedRevision)
      throw new BillingError('Your plan changed. Refresh and try again.');
    const now = new Date();
    if (
      renewal &&
      (!a?.autoRenew ||
        !a.authorization ||
        a.end > now ||
        +a.end + 7 * day <= +now ||
        id !== (a.nextPlan || a.plan) ||
        cadence !== (a.nextCadence || a.cadence))
    )
      throw new BillingError('Renewal unavailable.');
    const pending = await tx.billingInvoice.findFirst({ where: { userId, status: 'pending' } });
    if (pending) throw new BillingError('A payment is already pending. Check its status first.');
    if (
      renewal &&
      a &&
      (await tx.billingInvoice.findFirst({
        where: { userId, createdAt: { gte: a.end }, recurring: true },
      }))
    )
      throw new BillingError('Already attempted.');
    if (renewal && a?.nextPlan) {
      const counts = await usage(userId, tx);
      const limits = plans[a.nextPlan]?.limits;
      if (!limits || Object.entries(limits).some(([k, limit]) => counts[k] > limit)) {
        // A portfolio can grow after scheduling. Do not charge a different
        // price or put an over-limit customer on the scheduled plan.
        await tx.billingAccount.update({
          where: { userId },
          data: {
            autoRenew: false,
            cadence: 'expired',
            authorization: null,
            ...clearSchedule,
            revision: { increment: 1 },
          },
        });
        await syncPortfolio(tx, userId, rolePlans(user.role)[0]);
        await tx.notification.create({
          data: {
            userId,
            type: 'payment',
            title: 'Scheduled plan no longer fits',
            body: 'Your usage exceeds the scheduled limits. No charge was made. Choose a plan in Subscription.',
          },
        });
        return null;
      }
    }
    const data = quote(user.role, a, id, cadence, now, renewal);
    if (!renewal && (maximum === undefined || data.amount + data.vat > maximum))
      throw new BillingError('The price changed. Review your plan again.');
    return tx.billingInvoice.create({
      data: {
        ...data,
        userId,
        email: renewal ? a!.email! : user.email,
        recurring: recurring && cadence !== 'once',
        revision: a?.revision ?? 0,
        reference: 'PBILL-' + randomBytes(18).toString('hex'),
      },
    });
  });
}

export async function checkout(
  user: Actor,
  id: string,
  cadence: string,
  auto: boolean,
  revision: number,
  maximum: number,
) {
  const invoice = await openInvoice(user, id, cadence, auto, false, revision, maximum);
  if (!invoice) throw new BillingError('Unable to open this checkout.');
  const { reference, email } = invoice;
  try {
    const r = await paystack.initializePayment({
      reference,
      email,
      amount: invoice.amount + invoice.vat,
      channels: ['card'],
      callback_url: new URL(
        '/subscription?reference=' + reference,
        getAppUrl().includes('://') ? getAppUrl() : 'https://' + getAppUrl(),
      ).href,
      metadata: { type: 'subscription', plan: id },
    });
    if (
      !r.status ||
      r.data.reference !== reference ||
      new URL(r.data.authorization_url).origin !== 'https://checkout.paystack.com'
    )
      throw new Error('Checkout failed');
    await prisma.billingInvoice.update({
      where: { reference },
      data: { checkout: r.data.authorization_url },
    });
    return { url: r.data.authorization_url };
  } catch {
    await prisma.billingInvoice.updateMany({
      where: { reference, status: 'pending' },
      data: { status: 'failed' },
    });
    throw new BillingError('Checkout could not start. Try again.');
  }
}

// A paid invoice and its access change commit together. All entry points verify with Paystack.
export async function verifyBill(reference: string, owner?: string) {
  configured();
  const bill = await prisma.billingInvoice.findUnique({ where: { reference } });
  if (!bill || (owner && bill.userId !== owner))
    throw new BillingError('Unknown billing reference.');
  if (bill.paidAt) return bill.status;
  const response = await paystack.verifyPayment(reference);
  const charge = response.data;
  if (!response.status || charge.reference !== reference)
    throw new Error('Verification unavailable');
  if (charge.status !== 'success') {
    if (['failed', 'abandoned', 'reversed'].includes(charge.status)) {
      await failBill(reference);
      return 'failed';
    }
    return 'pending';
  }
  if (
    charge.amount !== bill.amount + bill.vat ||
    charge.currency !== 'NGN' ||
    !charge.id ||
    charge.customer.email.toLowerCase() !== bill.email.toLowerCase() ||
    charge.domain !== (process.env.PAYSTACK_SECRET_KEY!.startsWith('sk_live') ? 'live' : 'test')
  )
    throw new Error('Billing payment mismatch');
  return prisma.$transaction(async (tx) => {
    const userId = bill.userId;
    const a = await lock(tx, userId);
    // Serialize payment confirmation with close/failure updates for the same invoice.
    await tx.$queryRaw`SELECT reference FROM billing_invoices WHERE reference=${reference} FOR UPDATE`;
    const row = await tx.billingInvoice.findUniqueOrThrow({ where: { reference } });
    if (row.paidAt) return row.status;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
    const paidAt = new Date(charge.paid_at || Date.now());
    if (!Number.isFinite(+paidAt)) throw new Error('Invalid provider payment date');
    // Manual checkout starts on payment. Prorated upgrades keep the current
    // expiry and automatic renewals continue from the previous period.
    const upgrade = !!a && a.cadence !== 'trial' && +a.end === +row.end;
    const start = row.checkout && !upgrade && paidAt > row.start ? paidAt : row.start;
    const end = +start === +row.start ? row.end : periodEnd(start, row.cadence);
    const review =
      row.status !== 'pending' ||
      (a?.revision ?? 0) !== bill.revision ||
      plans[bill.plan]?.role !== user.role ||
      end <= new Date();
    const status = review ? 'review' : 'paid';
    await tx.billingInvoice.update({
      where: { reference },
      data: {
        status,
        paidAt,
        start,
        end,
        providerId: String(charge.id),
        checkout: null,
      },
    });
    const auth = charge.authorization;
    const authorization =
      bill.recurring && auth?.reusable && auth.authorization_code
        ? encryptSensitiveValue(auth.authorization_code)
        : null;
    if (!review) {
      const data = {
        plan: bill.plan,
        cadence: bill.cadence,
        start,
        end,
        revision: bill.revision + 1,
        trialUsed: true,
        autoRenew: !!authorization,
        authorization,
        email: bill.email,
        customer: charge.customer.customer_code,
        ...clearSchedule,
      };
      await tx.billingAccount.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      await syncPortfolio(tx, userId, bill.plan);
      if (bill.recurring && !authorization) {
        await tx.notification.create({
          data: {
            userId,
            type: 'payment',
            title: 'Automatic renewal is off',
            body: 'Your payment succeeded, but the card cannot be reused. Renew manually before your plan expires.',
            data: { reference },
          },
        });
      }
    }
    await tx.notification.create({
      data: {
        userId,
        type: 'payment',
        title: review ? 'Payment needs review' : 'Subscription payment received',
        body: plans[bill.plan].name + ' · ' + money(charge.amount) + ' · ' + reference,
        data: { reference },
      },
    });
    return status;
  });
}
export async function failBill(reference: string) {
  await prisma.$transaction(async (tx) => {
    const changed = await tx.billingInvoice.updateMany({
      where: { reference, status: 'pending' },
      data: { status: 'failed', checkout: null },
    });
    if (!changed.count) return;
    const bill = await tx.billingInvoice.findUniqueOrThrow({ where: { reference } });
    await tx.notification.create({
      data: {
        userId: bill.userId,
        type: 'payment',
        title: 'Subscription payment failed',
        body: 'Open Subscription to retry with a card.',
        data: { reference },
      },
    });
  });
}

export async function billingSweep() {
  const now = new Date();
  let errors = 0,
    attempts = 0;
  const pending = await prisma.billingInvoice.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });
  for (const b of pending) {
    try {
      await verifyBill(b.reference);
    } catch {
      errors++;
    }
  }
  const rows = await prisma.billingAccount.findMany({
    where: { end: { lte: now }, cadence: { not: 'expired' } },
    orderBy: { end: 'asc' },
    take: 200,
  });
  for (const a of rows) {
    try {
      const userId = a.userId;
      if (!a.autoRenew || +a.end + 7 * day <= +now) {
        await prisma.$transaction(async (tx) => {
          const current = await lock(tx, userId);
          if (current?.revision !== a.revision) return;
          if (await tx.billingInvoice.findFirst({ where: { userId, status: 'pending' } })) return;
          await tx.billingAccount.update({
            where: { userId },
            data: {
              autoRenew: false,
              cadence: 'expired',
              authorization: null,
              revision: { increment: 1 },
              ...clearSchedule,
            },
          });
          await syncPortfolio(tx, userId, rolePlans(plans[a.plan].role)[0]);
        });
        continue;
      }
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      if (!user.isActive || user.isBanned || !a.authorization) continue;
      const authorization_code = decryptSensitiveValue(a.authorization);
      const b = await openInvoice(
        user,
        a.nextPlan || a.plan,
        a.nextCadence || a.cadence,
        true,
        true,
        a.revision,
      );
      if (!b) continue;
      attempts++;
      // Never submit a second debit after a network timeout. Reconcile by reference.
      const response = await fetch('https://api.paystack.co/transaction/charge_authorization', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: 'Bearer ' + process.env.PAYSTACK_SECRET_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: b.email,
          amount: b.amount + b.vat,
          reference: b.reference,
          authorization_code,
          currency: 'NGN',
        }),
      });
      if (response.status === 400) {
        await failBill(b.reference);
        continue;
      }
      await verifyBill(b.reference);
    } catch (e) {
      if (!(e instanceof BillingError)) errors++;
    }
  }
  return { attempts, errors };
}

export async function verifiedTenantIds(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const paid = await prisma.billingAccount.findMany({
    where: {
      userId: { in: ids },
      plan: 'TENANT_VERIFIED',
      cadence: 'once',
      end: { gt: new Date() },
    },
    select: { userId: true },
  });
  const verified = await prisma.user.findMany({
    where: {
      role: 'tenant',
      id: { in: paid.map((p) => p.userId) },
      OR: [{ idVerified: true }, { ninVerified: true }],
    },
    select: { id: true },
  });
  return new Set(verified.map((u) => u.id));
}
