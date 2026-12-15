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
  if (local && !/^postgresql:\/\/qa@127\.0\.0\.1:55486\/(?:postgres|billing_test)$/.test(env.DATABASE_URL || '')) {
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
              AND t.tgfoid='public.billing_guard()'::regprocedure
              AND c.relname IN ('properties','listings','applications','saved_searches','listing_boosts',
                'agent_leads','agent_assignments','agent_property_assignments','marketing_listings',
                'organisations','org_members','buildings','units')) AS guards,
          EXISTS(SELECT 1 FROM pg_index WHERE indexrelid='public.billing_one_pending'::regclass
            AND indisvalid AND indisunique) AS pending,
          has_function_privilege(current_user,'public.billing_limits(text)','EXECUTE')
            AND has_function_privilege(current_user,'public.billing_usage(text,text)','EXECUTE')
            AND has_function_privilege(current_user,'public.billing_check(text,text)','EXECUTE') AS allowed,
          NOT row_security_active('public.billing_accounts')
            AND NOT row_security_active('public.billing_invoices')
            AND NOT row_security_active('public.listing_boosts')
            AND NOT row_security_active('public.saved_searches') AS server_role
      `;
        check('Billing tables protected by RLS', schema.protected === 4);
        check(
          'Server role can access billing records and quota functions',
          schema.allowed && schema.server_role,
        );
        check('All 13 quota triggers enabled', schema.guards === 13);
        check('Single pending checkout constraint', schema.pending);
        // Resolve the columns needed by Prisma without reading customer data.
        await tx.$queryRaw`
          SELECT l.country_id, l.jurisdiction_id, o.country_id, i.country_id, p.balance
          FROM public.listings l, public.organisations o, public.invoices i, public.paystack_accounts p
          LIMIT 0`;
        check('Property, organisation and payment schema available', true);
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
        const [accounts] = await tx.$queryRaw`
          WITH catalogue AS (
            SELECT key, value->>'role' AS role FROM jsonb_each(${JSON.stringify(plans)}::jsonb)
            WHERE (value->>'monthly')::int > 0
          )
          SELECT count(*)::int AS invalid FROM public.billing_accounts a
          JOIN public.users u ON u.id = a."userId"
          LEFT JOIN catalogue c ON c.key = a.plan
          LEFT JOIN catalogue n ON n.key = a."nextPlan"
          WHERE c.role IS DISTINCT FROM u.role::text
             OR a."end" <= a.start
             OR a.cadence NOT IN ('once','trial','monthly','annual','expired')
             OR (a.cadence = 'once') <> (c.role = 'tenant')
             OR (a."autoRenew" AND (a.cadence NOT IN ('monthly','annual')
                    OR nullif(a.authorization,'') IS NULL OR nullif(a.email,'') IS NULL))
             OR (a."nextPlan" IS NULL) <> (a."nextCadence" IS NULL)
             OR (a."nextPlan" IS NOT NULL AND (NOT a."autoRenew"
                    OR n.role IS DISTINCT FROM c.role OR a."nextCadence" NOT IN ('monthly','annual')))
        `;
        check('Recognised plans and complete renewal records', accounts.invalid === 0);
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
