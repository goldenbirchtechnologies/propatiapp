import { describe, expect, it } from 'vitest';
import { checkStaging } from '../../scripts/staging-config';

const staging = {
  NEXT_PUBLIC_APP_URL: 'https://staging.example.org',
  DATABASE_URL: 'postgresql://postgres.stage:fixture@aws-0.pooler.supabase.com:6543/postgres',
  DIRECT_URL: 'postgresql://postgres:fixture@db.stage.supabase.co:5432/postgres',
  KV_REST_API_URL: 'https://kv.example.org',
  KV_REST_API_TOKEN: 'local-fixture',
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_clerkFixture',
  CLERK_SECRET_KEY: 'sk_test_clerkFixture',
  CLERK_WEBHOOK_SECRET: 'whsec_fixture',
  PAYSTACK_SECRET_KEY: 'sk_test_paystackFixture',
  NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: 'pk_test_paystackFixture',
  CRON_SECRET: 'job-fixture-'.repeat(4),
  ENCRYPTION_KEY: 'data-fixture-'.repeat(4),
};

describe('offline staging checks', () => {
  it('separates core settings from optional provider readiness', () => {
    const checks = checkStaging(staging);
    expect(checks.errors).toEqual([]);
    expect(checks.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('Electricity'), expect.stringContaining('Email'),
    ]));
  });

  it.each([
    ['NEXT_PUBLIC_APP_URL', 'https://propati.ng'],
    ['NEXT_PUBLIC_APP_URL', 'https://www.propati.ng'],
    ['NEXT_PUBLIC_APP_URL', 'https://staging.example.org/unsafe?token=fixture'],
    ['VERCEL_ENV', 'production'],
    ['AUTH_BYPASS', 'true'],
    ['AGREEMENT_TEST_DB', 'local'],
    ['PAYSTACK_SECRET_KEY', 'sk_live_fixture'],
    ['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'pk_live_fixture'],
    ['NEXT_PUBLIC_DATABASE_URL', staging.DATABASE_URL],
    ['REMITA_LIVE_ENABLED', 'true'],
    ['DATABASE_URL', staging.DIRECT_URL],
    ['DIRECT_URL', staging.DIRECT_URL.replace('db.stage', 'db.other')],
    ['KV_REST_API_TOKEN', ''],
    ['CLERK_WEBHOOK_SECRET', 'placeholder'],
    ['CRON_SECRET', 'x'.repeat(40)],
    ['ELECTRICITY_TOKEN_ENCRYPTION_KEY', staging.ENCRYPTION_KEY],
  ])('rejects unsafe or incomplete %s without logging its value', (key, value) => {
    const result = checkStaging({ ...staging, [key]: value });
    expect(result.errors.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toContain('fixture');
  });
});
