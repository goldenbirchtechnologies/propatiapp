# PropatiBox production deployment and recovery

This is the operational handoff for production. It records the checks that must be evidenced before a release is signed off; it does not treat a configured value or a successful local build as proof of an external account approval.

## Staging candidate

Use a separate staging project and synthetic accounts. Keep the public canonical origin at `https://propati.ng`. The application origin for callbacks must be the actual HTTPS staging host.

### Configuration

Supply the staging values from the deployment secret manager. For a local review, use `npm run staging:check -- --local` on Node.js 20.12+ with the Git-ignored `.env.staging.local`. This reads only that file, so development settings cannot fill a missing staging value. The regular `staging:check` and `staging:build` commands use injected settings with normal Next.js production file fallbacks. They do not load the local staging profile. Run the build in a clean checkout or deployment environment.

Use the Preview environment of the dedicated Vercel project. In a shared project, restrict credentials to the staging branch. Keep a stable HTTPS alias for `NEXT_PUBLIC_APP_URL` and callbacks. Use `--environment preview` and specify the project and scope on CLI deployments. Check that the deployment target is Preview before assigning the staging alias. A stable alias must be moved to the new deployment on each release.

Set up one [Clerk test webhook](https://clerk.com/docs/guides/development/webhooks/syncing) at `<origin>/api/webhook/clerk` for `user.created`, `user.updated` and `user.deleted`. Store that endpoint's signing secret in `CLERK_WEBHOOK_SECRET`. For a protected deployment, configure a dedicated [Vercel automation header](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation) on that endpoint. Keep credentials out of URLs, logs and client variables. Verify a signed test delivery with a synthetic account. Leave production callbacks unchanged.

Before a CLI upload, review `vercel deploy --dry --environment preview` with the intended project linked. The [Vercel ignore rules](../.vercelignore) exclude local credentials, cached builds, uploads and unrelated files. Run migrations separately from the repository checkout. Only the Prisma schema is needed in the deployment package.

| Area | Staging settings and checks |
| --- | --- |
| Application | Set `NEXT_PUBLIC_APP_URL` to the HTTPS origin, `AUTH_BYPASS=false`, and leave `BILLING_TEST_DB` and `AGREEMENT_TEST_DB` unset. Never expose a private key through `NEXT_PUBLIC_`. |
| Database | Copy both strings from the same staging project. This repository uses the transaction pooler on port 6543 for `DATABASE_URL` and the direct endpoint on 5432 for `DIRECT_URL`. Check the [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) for connection types and network support. Confirm the project reference against the approved staging project before migrations. |
| Identity | Use a Clerk test instance with `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and its own `CLERK_WEBHOOK_SECRET`. Register the staging return URLs and the active webhook endpoint. Check sign-in, role redirects, MFA and account switching. |
| Rate limiting | Set `RATE_LIMIT_DRIVER=vercel_kv`, `KV_REST_API_URL` and `KV_REST_API_TOKEN` for a dedicated staging store. Check that two successive listing requests consume quota. |
| Data protection | Set separate staging values for `ENCRYPTION_KEY` and `CRON_SECRET`. If configured, `MFA_SESSION_SECRET` needs at least 32 characters. For electricity token tests, set a separate `ELECTRICITY_TOKEN_ENCRYPTION_KEY` that decodes to 32 bytes. Keep production jobs off the staging project. |
| Payments | Use the Paystack test pair, an explicit `BILLING_VAT_ENABLED` setting and staging callbacks. Keep `REMITA_LIVE_ENABLED=false`. Production-mode builds disable local Remita simulation and demo gateways. Run those cases in the isolated test suite. |
| Messaging and uploads | Restrict delivery to controlled inboxes and devices. Configure separate provider accounts for storage, email and verification where those flows are under test. Record any mocked integrations in the release ticket. |

### Verification order

1. Run `npm run staging:check`. This offline check prints setting names and fixed diagnostics. It cannot prove credentials are valid or identify whether an external account holds production data. Resolve every failure and review warnings for the workflows being tested.
2. Run the [CI workflow](../.github/workflows/ci.yml) on the candidate commit. Its two disposable PostgreSQL services cover [billing](BILLING.md) and [agreement signing](AGREEMENT_SIGNING.md), including intentional file corruption. Never run those fixture tests on the hosted staging database.
3. After confirming the database target, run `npx prisma migrate status` and review pending migrations. Apply the reviewed migrations to staging with `npx prisma migrate deploy`, then rerun the status check. Run `npm run db:check-schema` to compare the resulting database with the Prisma model. The comparison is read-only. Exit code 2 means Prisma found differences. Investigate those before promotion. Retain the billing checks for database triggers and access policies that the Prisma model does not describe.
4. Run `npm run staging:build` with the same staging settings. This checks configuration, generates Prisma Client, builds Next.js and validates the production route manifests. Keep secrets out of build logs and artifacts shared outside the deployment system.
5. On the deployed candidate, run `npm run portals:smoke -- https://staging.example.org` with the actual staging origin. Complete the signed-in checks below. Record the commit, migration status, deployment URL, checks and outstanding provider limitations before promotion.

## Release sequence

1. Run `npx prisma generate && npx prisma migrate deploy` against a staging Supabase project.
2. Run `npm test` and the focused legal-integrity tests.
3. Run `npm run build` with production-like environment variables and complete the [portal release checks](#portal-release-checks).
4. Apply the same migrations to production during the approved change window.
5. Verify `https://propati.ng/api/health`, Clerk sign-in, a signed agreement download, stamp-duty verification, and an admin evidence-pack export.

## Portal release checks

The [deployment decision](PORTAL_WORKSPACE_AUDIT.md#phase-5-implementation--deployment-decision) keeps the public site, shared API and authenticated workspaces in one project. This change needs no new DNS records, Clerk application, database migration or provider configuration.

1. Run `npm run portals:check` immediately after `npm run build` in the same checkout. CI runs this check too. It reads the production manifests in `.next` or `NEXT_DIST_DIR`, checks registered pages and aliases, dashboard and API source entries, shared handlers, rewrite destinations, sitemap URLs and cron registrations. Attach the route counts and shared JavaScript report to the release ticket. File sizes are diagnostic only.
2. Start the [local standalone preview](#local-standalone-preview). In a second terminal run `npm run portals:smoke -- http://localhost:3135`. Repeat against the HTTPS origin of the candidate staging deployment. Use the origin alone, without credentials, paths, queries or bypass tokens. For a protected Preview, run `smokePortals` from [the release checks](../scripts/portal-deployment.ts) with a request function that verifies the staging origin before attaching the automation header. Keep redirects manual and omit cookies so the app sees a signed-out visitor.
3. The smoke test sends anonymous GETs without following redirects. It checks the sitemap, canonical links on every listed page, discovery aliases, the Shortlets pilot, robots file and a sample of the homepage JavaScript and CSS. It also checks the workspace redirect to sign-in, a 401 from `/api/orgs`, database health and sale and rent searches. A timeout, unexpected response, 429 or 503 fails the run. Check connectivity, database access and the production KV rate limiter before retrying. Keep authorization and rate limits enabled.
4. On staging, use published sale and rental fixtures to verify actual search results, details, sign-in return, applications and the Shortlets pilot. An empty search response can pass the automated filter check. Test workspace switching, membership revocation, selected-property access and cross-account isolation with real Clerk sessions. Follow the [authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) for payment retries, settlement and remaining release gates.
5. Confirm that only the approved production project runs `/api/cron/subscriptions` and `/api/cron/paystack-reconcile`. Check provider dashboards for the correct Clerk, Paystack, Remita and verification callback destinations. The build check can only see schedules in this repository. The smoke test never invokes jobs, callbacks or payment actions.

If the candidate fails, keep traffic on the last verified deployment. After promotion, restore that deployment in the same project and repeat the smoke and signed-in checks. For a future routing trial, remove the trial route first and verify the original origin serves the canonical path and aliases. Keep the shared database, webhook handlers and schedules in place during rollback.

### Local standalone preview

Use a disposable database with the migrations applied and a working KV REST endpoint. A build without database access can cache zero public counts until the statistics route revalidates. Check the counts against known fixtures.

Run these commands in PowerShell from the repository root after a fresh build with the default output directory. The standalone server needs the static files alongside the application. Vercel handles static files separately.

```powershell
if (!(Test-Path -LiteralPath .next/standalone/.next/static)) {
  Copy-Item -LiteralPath .next/static -Destination .next/standalone/.next/static -Recurse
}
if (!(Test-Path -LiteralPath .next/standalone/public)) {
  Copy-Item -LiteralPath public -Destination .next/standalone/public -Recurse
}
$env:HOSTNAME = 'localhost'
$env:PORT = '3135'
node .next/standalone/server.js
```

Use `localhost` for both the server and the client. The Windows preview encountered middleware timeouts with the numeric loopback hostname. Keep the generated standalone directory private because it can include local environment files.

## Domain and TLS

- `propati.ng` and `www.propati.ng` must resolve to the approved Vercel project.
- `api.propati.ng` must resolve to the approved API deployment if a separate API origin is used.
- Vercel must show the domains as valid and TLS certificates as issued before DNS is considered complete.
- Verify HTTP redirects to HTTPS, HSTS, certificate expiry, Clerk allowed origins, webhook URLs, CORS, and Paystack callback URLs after DNS propagation.
- Record the Vercel project, DNS-zone owner, registrar account owner, certificate check date, and expiry date in the release ticket.

## Supabase PITR restore drill

1. Confirm PITR is enabled and record the retention window in the change ticket.
2. Select a timestamp containing a known synthetic agreement, signature, evidence pack, and payment fixture.
3. Restore to a new Supabase project. Never overwrite production during the drill.
4. Apply environment variables to a temporary deployment and run `npx prisma migrate deploy` only if the restored schema requires pending migrations.
5. Verify row counts, legal-integrity verification endpoints, evidence export, and a representative user journey.
6. Record restore start/end timestamps, RPO, RTO, missing records, and the person who approved the result.

## Operational ownership

| Responsibility | Primary role | Backup role | Evidence location |
|---|---|---|---|
| Incident response | Engineering Lead | Backend Engineer | Incident ticket |
| Database/PITR | Backend Engineer | Engineering Lead | Recovery drill |
| Privacy requests | Data Protection Officer | Engineering Lead | DSAR register |
| Legal agreement integrity | Legal Operations owner | Engineering Lead | Integrity verification receipt |
| Domain/TLS/DNS | Platform owner | Engineering Lead | Release ticket |
| CAC/company records | Company secretary / legal owner | Engineering Lead | Corporate records |

Named people, external account ownership, and approvals must be filled in by the operating team; the repository cannot safely invent them.
