// Read-only launch checks. Never display database URLs, payment secrets or customer details.
const { PrismaClient } = require('@prisma/client');
const { loadEnvConfig } = require('@next/env');
const plans = require('../src/config/plans.json');
const { crons } = require('../vercel.json');

const local = process.argv.includes('--local');
const configOnly = process.argv.includes('--config-only');
loadEnvConfig(process.cwd());
const env = process.env;
let failed = 0;
function check(label, ok) {
  console.log(ok ? 'PASS' : 'FAIL', label);
  if (!ok) failed++;
}

function checkConfig() {
  if (local) return;
  check(
    'Live Paystack secret and public keys',
    /^sk_live_[a-zA-Z0-9]{16,}$/.test(env.PAYSTACK_SECRET_KEY || '') &&
      /^pk_live_[a-zA-Z0-9]{16,}$/.test(env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || ''),
  );
  check(
    'Clerk production credentials',
    env.CLERK_SECRET_KEY?.startsWith('sk_live_') &&
      env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_'),
  );
  const url = URL.canParse(env.NEXT_PUBLIC_APP_URL) ? new URL(env.NEXT_PUBLIC_APP_URL) : null;
  check(
    'HTTPS callback origin',
    url &&
      url.protocol === 'https:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      url.href === url.origin + '/',
  );
  for (const name of ['ENCRYPTION_KEY', 'CRON_SECRET']) {
    const value = env[name] || '';
    check(
      name + ' configured',
      value.length >= 32 && !/replace-with|your[_-]|placeholder|^(.)\1+$/i.test(value),
    );
  }
  check('VAT setting explicitly selected', ['true', 'false'].includes(env.BILLING_VAT_ENABLED));
  check(
    'Renewal job registered',
    crons.some((job) => job.path === '/api/cron/subscriptions'),
  );
}

async function checkDatabase() {
  if (configOnly) return;
  if (local && env.DATABASE_URL !== 'postgresql://qa@127.0.0.1:55486/postgres') {
    throw Error('Use the isolated database');
  }
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        const [schema] = await tx.$queryRaw`
        SELECT
          (SELECT count(*)::int FROM pg_tables WHERE schemaname='public' AND rowsecurity
            AND tablename IN ('billing_accounts','billing_invoices','saved_searches','listing_boosts')) AS protected,
          (SELECT count(*)::int FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
            WHERE t.tgname='billing_guard' AND t.tgenabled IN ('O','A')
              AND c.relnamespace='public'::regnamespace
              AND t.tgfoid='public.billing_guard()'::regprocedure) AS guards,
          EXISTS(SELECT 1 FROM pg_index WHERE indexrelid='public.billing_one_pending'::regclass
            AND indisvalid AND indisunique) AS pending,
          has_function_privilege(current_user,'public.billing_limits(text)','EXECUTE')
            AND has_function_privilege(current_user,'public.billing_usage(text,text)','EXECUTE') AS allowed,
          NOT row_security_active('public.billing_accounts')
            AND NOT row_security_active('public.billing_invoices') AS server_role
      `;
        check('Billing tables protected by RLS', schema.protected === 4);
        check(
          'Server role can access billing records and quota functions',
          schema.allowed && schema.server_role,
        );
        check('All 13 quota triggers enabled', schema.guards === 13);
        check('Single pending checkout constraint', schema.pending);
        const now = new Date();
        const legacy = {
          status: { in: ['active', 'past_due', 'trialing'] },
          currentPeriodEnd: { gt: now },
        };
        const oldUser = await tx.userSubscription.count({ where: legacy });
        const oldOrg = await tx.orgSubscription.count({ where: legacy });
        check(
          'No active legacy subscriptions awaiting reconciliation (' + (oldUser + oldOrg) + ')',
          oldUser + oldOrg === 0,
        );
        const invalid = await tx.billingAccount.count({
          where: {
            OR: [
              { plan: { notIn: Object.keys(plans) } },
              { autoRenew: true, OR: [{ authorization: null }, { email: null }] },
            ],
          },
        });
        check('Recognised plans and complete renewal records', invalid === 0);
        const review = await tx.billingInvoice.count({
          where: {
            OR: [
              { status: 'review' },
              { status: 'pending', createdAt: { lt: new Date(+now - 86400000) } },
            ],
          },
        });
        check('No stale or disputed billing payments (' + review + ')', review === 0);
      },
      { timeout: 15000 },
    );
  } finally {
    await db.$disconnect();
  }
}

checkConfig();
checkDatabase()
  .catch((error) => {
    check(
      'Database connectivity, migration state and permissions (' +
        (error.code || 'configuration') +
        ')',
      false,
    );
  })
  .finally(() => {
    process.exitCode = failed ? 1 : 0;
  });
