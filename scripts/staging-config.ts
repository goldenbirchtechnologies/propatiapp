import { PORTAL_ORIGIN } from '../src/lib/portal-registry';

type Environment = Record<string, string | undefined>;

// Offline only. Return fixed messages so even malformed URLs and keys stay out of CI logs.
export function checkStaging(env: Environment) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const check = (ok: unknown, message: string) => {
    if (!ok) errors.push(message);
  };
  const configured = (value?: string) =>
    !!value?.trim() && !/placeholder|replace[-_ ]with|your[-_]|^(\S)\1+$|[<>]|\.\.\./i.test(value);
  const secret = (value?: string) => configured(value) && (value?.trim().length ?? 0) >= 32;
  function parse(value?: string) {
    try {
      return value && configured(value) ? new URL(value) : null;
    } catch {
      return null;
    }
  }
  function httpsOrigin(value?: string) {
    const url = parse(value);
    return url?.protocol === 'https:' && url.href === url.origin + '/' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? url : null;
  }

  const app = httpsOrigin(env.NEXT_PUBLIC_APP_URL);
  const production = new URL(PORTAL_ORIGIN).hostname;
  check(app && ![production, 'www.' + production].includes(app.hostname) && env.VERCEL_ENV !== 'production',
    'NEXT_PUBLIC_APP_URL must be an HTTPS staging origin outside the production site.');
  check(!['true', '1'].includes(env.AUTH_BYPASS?.trim().toLowerCase() ?? '') &&
    env.BILLING_TEST_DB !== 'local' && env.AGREEMENT_TEST_DB !== 'local',
    'Disable AUTH_BYPASS and local database test flags.');
  check(!Object.keys(env).some(key => key.startsWith('NEXT_PUBLIC_') && env[key] &&
    /(?:SECRET|PRIVATE_KEY|ENCRYPTION_KEY|DATABASE_URL|DIRECT_URL|SERVICE_ROLE|KV_REST_API_TOKEN)/.test(key)),
    'Remove server credentials from NEXT_PUBLIC_ variables.');

  const db = parse(env.DATABASE_URL);
  const direct = parse(env.DIRECT_URL);
  function postgres(url: URL | null, port: string) {
    return !!url && ['postgres:', 'postgresql:'].includes(url.protocol) && url.port === port &&
      !!url.username && !!url.password && url.pathname.length > 1 &&
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  }
  check(postgres(db, '6543'), 'Set DATABASE_URL to the staging PostgreSQL pooler on port 6543.');
  check(postgres(direct, '5432'), 'Set DIRECT_URL to the staging migration connection on port 5432.');
  if (db && direct) {
    const project = (url: URL) => url.hostname.match(/^db\.([^.]+)\.supabase\.co$/)?.[1] ??
      (url.hostname.endsWith('.pooler.supabase.com') ? url.username.split('.')[1] : undefined);
    const pooledRef = project(db);
    const directRef = project(direct);
    check(db.pathname === direct.pathname && (!pooledRef || !directRef || pooledRef === directRef),
      'DATABASE_URL and DIRECT_URL must target the same staging project and database.');
    if (!pooledRef || !directRef) warnings.push('Confirm both database endpoints belong to the intended staging project.');
  }

  check(httpsOrigin(env.KV_REST_API_URL) && configured(env.KV_REST_API_TOKEN) &&
    (!env.RATE_LIMIT_DRIVER || env.RATE_LIMIT_DRIVER === 'vercel_kv'),
    'Configure KV_REST_API_URL and KV_REST_API_TOKEN for the shared rate limiter.');
  for (const [service, publicKey, privateKey] of [
    ['Clerk', env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, env.CLERK_SECRET_KEY],
    ['Paystack', env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY, env.PAYSTACK_SECRET_KEY],
  ] as const) {
    check(configured(publicKey) && publicKey?.startsWith('pk_test_') &&
      configured(privateKey) && privateKey?.startsWith('sk_test_'),
      service + ' requires a non-production key pair for this staging profile.');
  }
  check(configured(env.CLERK_WEBHOOK_SECRET) && env.CLERK_WEBHOOK_SECRET?.startsWith('whsec_'),
    'Set CLERK_WEBHOOK_SECRET for the staging webhook.');
  check(env.REMITA_LIVE_ENABLED !== 'true' && !env.REMITA_API_SECRET_KEY?.startsWith('sk_live_'),
    'Disable live Remita processing and remove live RemitaConnect keys.');
  check(secret(env.ENCRYPTION_KEY), 'Set an independent ENCRYPTION_KEY of at least 32 characters.');
  check(secret(env.CRON_SECRET), 'Set a staging CRON_SECRET of at least 32 characters.');
  if (env.MFA_SESSION_SECRET) check(secret(env.MFA_SESSION_SECRET), 'Use at least 32 characters for MFA_SESSION_SECRET.');
  if (!env.ELECTRICITY_TOKEN_ENCRYPTION_KEY) {
    warnings.push('Electricity token storage needs a dedicated ELECTRICITY_TOKEN_ENCRYPTION_KEY.');
  } else {
    const key = env.ELECTRICITY_TOKEN_ENCRYPTION_KEY;
    check(configured(key) && key !== env.ENCRYPTION_KEY &&
      Buffer.from(key, /^[a-f0-9]{64}$/i.test(key) ? 'hex' : 'base64').length === 32,
      'ELECTRICITY_TOKEN_ENCRYPTION_KEY must be a separate 32-byte key.');
  }
  if (!['true', 'false'].includes(env.BILLING_VAT_ENABLED ?? '')) warnings.push('Select BILLING_VAT_ENABLED before billing QA.');
  if (!configured(env.RESEND_API_KEY)) warnings.push('Email delivery is mocked. Verify sign-in and signing codes with test inboxes.');
  return { errors, warnings };
}
