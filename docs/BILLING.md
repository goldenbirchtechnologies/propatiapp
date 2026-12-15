# PropatiBox billing

## Customer flow

Use `/pricing` to compare plans, then `/subscription` to open the signed-in role's billing screen. The dashboard also links to billing. Admin sees confirmed revenue and recent transactions. Other roles see their own usage, pending payment, plan choices and receipts.

The catalogue in `src/config/plans.json` stores naira prices and cap amounts. Billing invoices and Paystack requests use integer kobo. Annual billing costs 10.2 monthly payments. Tenant verification costs ₦2,500 once. Tenant benefits require an ID or NIN check, including after a successful payment.

| Role | Monthly options | What consumes capacity |
| --- | --- | --- |
| Landlord | Free, ₦5,000 Pro, ₦15,000 Portfolio | Submitted and verified properties, draft properties, active and draft listings, assignments, organisation seats |
| Agent | Free, ₦3,500 Pro, ₦15,000 Agency | Listing assignments and published inventory deduplicated by source, leads and boosts per Lagos calendar month, organisation seats |
| Estate manager | Free, ₦25,000 Starter, ₦60,000 Growth, ₦150,000 Business | All owned organisations combined, buildings, units, residents, listings and seats |
| Tenant | Free or Verified | Open applications and saved searches |
| Admin | Internal access | No customer plan |

An agent boost features an eligible listing for seven days. Organisation membership counts the owner plus active members and pending invitations. Seats apply to the existing organisation system. They do not create separate landlord or agent workspaces. Business includes 500 units. Larger contracts require a separately approved configuration.

* The first paid tier offers a single 14-day trial to recurring roles without billing history. A purchase during trial begins a new paid period immediately.
* The server quotes the price and calculates it again at checkout. It rejects a higher total or stale account revision. Same-interval upgrades charge the remaining difference. A reusable card is required to schedule a change. Otherwise choose the new plan at expiry.
* Checkout is card-only. Auto-renew is opt-in and requires a reusable Paystack authorization. Cancel renewal to retain paid access through the period. After an attempted renewal fails, retry manually during the seven-day grace period. A timed-out debit is verified by reference before any further attempt.
* Expiry restores free limits. Existing records remain accessible. Reduce usage or upgrade before adding more. Scheduled downgrades check usage at scheduling time.
* Read-only admin plan endpoints reflect the catalogue. Change numeric limits with a matching SQL migration and run the parity test.

## Release checks

Run `npm run billing:check -- --config-only` in the target environment to check for live Clerk and Paystack credentials, an HTTPS callback origin, encryption and cron secrets, an explicit VAT choice and a registered renewal job. This reads configuration without printing values or contacting the providers. It cannot confirm that a key is accepted or that Paystack delivers events.

After migrating staging, run `npm run billing:check` with the deployed server credentials. The database checks run in a read-only transaction. Resolve every failure, including legacy subscriptions, stale checkouts or payments requiring review. For an isolated PostgreSQL test instance use `npm run billing:check -- --local` with the same database URL as the local integration suite. The local check skips production credential validation.

A fresh manual checkout starts when the provider confirms payment. Prorated upgrades keep the original renewal date. The worker checks capacity again at renewal for scheduled plan changes. If the new allowance is insufficient, it stops automatic billing, expires the old plan and notifies the owner without charging. If a card cannot be reused, the payment still activates the plan and a notification explains how to renew manually.

## Operations

1. Inventory existing paid legacy subscriptions and outstanding transactions. Reconcile paid-through dates, old provider plans, and organisation ownership before switching over. Do not run legacy automatic charges alongside the new renewal worker. Legacy payment records are not automatically converted to card consents.
2. Back up the database. Apply the two Prisma migrations in order with `npx prisma migrate deploy` on a staging copy first. Schema push alone omits the database triggers, RLS, functions and pending-invoice index. The app requires the trusted database role that owns the billing functions and tables.
3. Configure the normal app URL, Paystack test keys, a stable 32-byte `ENCRYPTION_KEY` and a strong `CRON_SECRET`. Confirm the tax treatment before enabling `BILLING_VAT_ENABLED=true`. Default is off. The configured rate applies to subscription prices and collection platform fees. Reconcile provider fees against actual settlement reports.
4. Register `/api/webhook/paystack` as the signed webhook. The application manages renewals using Paystack reusable card authorizations. Do not additionally create Paystack subscription schedules. Verify the daily Vercel job for `/api/cron/subscriptions` sends the bearer secret. Check non-200 responses and stale pending invoices daily. The worker handles up to 100 pending payments and 200 due accounts per run. Increase frequency as volume grows.
5. In test mode check every role, callback before webhook and webhook before callback, duplicate events, failed cards, cancellation, expiry and over-limit writes. Confirm billing receipts are private. Reconcile `review` receipts with Paystack by reference before a manual refund or correction. A successful payment against a superseded or closed checkout does not automatically grant access.
6. Run `npm run build` and the billing tests before enabling live keys. Never use production data for the integration suite. The database test requires a disposable migrated local PostgreSQL database owned by qa on port 55486 with `BILLING_TEST_DB=local`.

## Collection assumptions

Rent uses 3.5% initially and 1.5% on recognized renewals. Sale uses 1% and short lets use 6%. Caution deposits have zero platform fee. Direct listing checkout treats an existing agency allocation as included in the amount, capped at 10%, and subtracts the platform share before computing the agent remainder. Confirm this treatment against agency agreements before rollout.

Service invoices add the estate plan’s capped platform fee, configured VAT and an estimated local gateway fee so the estate retains the base invoice amount. Free, Starter, Growth and Business use 1.5%, 1%, 0.75% and 0.5% capped at ₦2,500, ₦1,500, ₦1,000 and ₦750 respectively. Subscription prices absorb processing costs.
