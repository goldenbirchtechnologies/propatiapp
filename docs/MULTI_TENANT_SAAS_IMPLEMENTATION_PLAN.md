# PropatiBox Multi-Tenant SaaS Implementation Plan

**Product direction:** estate-management SaaS first, followed by landlord and agency workspaces  
**Primary customer:** Nigerian estate and property-management businesses  
**Status:** implementation baseline  
**Scope:** application, database, billing, security, operations, and launch readiness

## 1. Outcome

Turn PropatiBox into a subscription SaaS in which each estate-management business has an isolated workspace, its own staff, portfolio, residents, operations, billing account, documents, and reports. A customer can create an organisation, invite staff, import a portfolio, operate the estate workspace, subscribe through Paystack, and continue to access its records according to plan status and role permissions.

The first commercial release should support:

- one estate-management customer owning one or more organisations;
- buildings, units, listings, residents, tenancies, service charges, utilities, maintenance, documents, imports, reports, and short-let operations scoped to an organisation;
- owner, manager, accountant, maintenance, and read-only staff access;
- free, Starter, Growth, and Business estate plans;
- monthly and annual Paystack checkout, trial, renewal, cancellation, grace period, receipts, and quota enforcement;
- resident access to records that belong to the resident's tenancy without exposing the wider organisation;
- audit events, support tooling, backups, monitoring, and incident recovery.

The marketplace remains a shared public surface. An organisation's private operating data stays behind organisation authorization. Public listing visibility is an explicit publishing decision and never grants access to the private workspace.

## 2. Current baseline and important gaps

The repository already contains useful building blocks.

| Area | Existing implementation | Decision for this plan |
|---|---|---|
| Auth | Clerk plus a Prisma `User`, with roles including `estate_manager` and `admin` | Keep Clerk. Treat the Prisma user as the actor and organisation membership as the workspace authorization source. |
| Organisation model | `Organisation`, `OrgMember`, invites, owner invites, logo, country, plan tier, unit/seat limits | Keep the model. Add the missing lifecycle, billing, and audit fields through additive migrations. |
| Estate registry | `Building -> Unit`, both with `organizationId` | Keep the hierarchy. Preserve the existing Prisma field names and database mappings. |
| Organisation APIs | `/api/orgs/[id]` routes for buildings, units, tickets, imports, reports, ledger, subscription, members, and listings | Make every route use one shared access helper and quota service. |
| Estate dashboard APIs | Financials, analytics, service charges, tenants, utilities, shortlets, conversations, and command routes | Inventory every route and remove owner-only filters where an active member should have access. |
| Billing | Mature user-level `BillingAccount` and `BillingInvoice` flow in `src/lib/billing.ts`, with Paystack, trials, renewals, VAT option, and quota checks | Generalise the flow to an organisation payer. Keep user-level billing for landlord, agent, and tenant products during the transition. |
| Organisation billing | `OrgSubscription` exists but is not the canonical path used by the current billing service. `useOrganizationBilling` is a mock client fetch. | Replace both with one production organisation billing model and server-backed queries. Keep `OrgSubscription` only as a migration source until retired. |
| Access control | Several local owner/member checks and facility-specific helpers | Consolidate into `src/lib/organizations/access.ts`. Existing helpers become wrappers, then are removed. |
| Database protections | Billing tables have dedicated protection checks. Organisation data relies mainly on application predicates | Add PostgreSQL RLS policies for organisation-scoped tables after the application policy is stable. |
| Framework documentation | Some docs say Next.js 14 while `package.json` currently resolves Next 15.5.x | Do not combine the SaaS work with a framework upgrade or downgrade. Update documentation to the installed version separately. |

The most important gap is billing ownership. Estate plans currently resolve from the user-level `BillingAccount`, while the product is sold to an organisation. The target state is one organisation subscription, with the organisation owner as the Paystack payer and authorised organisation members able to view billing according to permission.

## 3. Target tenancy model

### 3.1 Tenant boundary

`Organisation` is the tenant boundary for estate-management SaaS. Every private estate record must be reachable through exactly one organisation ID, either directly or through a relation whose parent carries the organisation ID.

The application will use `organisationId` in service and authorization APIs. Existing models with `orgId` keep their current Prisma field and `@map("org_id")` mapping until a later cleanup. This avoids a risky table rename while giving application code one vocabulary.

Organisation ownership and membership are separate concepts.

- `Organisation.ownerId` identifies the commercial account owner.
- `OrgMember` grants workspace access to other users.
- A user may belong to multiple organisations.
- The request URL identifies the active organisation. The server validates that the actor has access to that organisation on every request.
- A client-supplied organisation ID is only an input candidate. It is never proof of access.

### 3.2 Access roles

Retain the existing `OrgMemberRole` values and formalise their permissions.

| Permission area | Owner | Manager | Accountant | Maintenance | Owner view |
|---|---:|---:|---:|---:|---:|
| View portfolio and residents | yes | yes | yes | scoped | yes |
| Create and edit buildings and units | yes | yes | no | no | no |
| Import portfolio data | yes | yes | no | no | no |
| Publish and manage listings | yes | yes | no | no | no |
| View financials and ledger | yes | yes | yes | no | yes |
| Create and issue service charges | yes | yes | yes | no | no |
| Create and manage maintenance tickets | yes | yes | no | yes | no |
| Assign contractors and approve work | yes | yes | no | configured | no |
| Manage staff, roles, and invites | yes | yes, configurable | no | no | no |
| Manage subscription and billing owner data | yes | no | no | no | no |
| Export organisation data | yes | configurable | configurable | no | no |
| Delete or archive organisation data | yes, with safeguards | no | no | no | no |

The existing `permissions`, `scope`, `propertyIds`, and `includeFutureProperties` fields can support a first release. The access service must interpret them centrally. Do not add permission logic directly to individual route handlers.

### 3.3 Resident boundary

Residents are users attached to units or tenancies. They are not organisation staff seats unless the organisation explicitly invites them as staff. A resident may view their own tenancy, charges, receipts, maintenance requests, notices, and documents explicitly shared with them. A resident must not receive organisation-wide portfolio, staff, financial, or resident-directory access.

## 4. Target architecture

```text
Clerk session
    -> Prisma User
    -> Organisation context from URL
    -> requireOrganisationAccess(actor, organisationId, permission)
    -> quota and feature checks
    -> service layer transaction
    -> Prisma query containing the organisation predicate
    -> audit event and cache revalidation
```

### 4.1 Access service

Create `src/lib/organizations/access.ts` with these server-only functions.

```ts
type OrganisationPermission =
  | 'organisation.view'
  | 'organisation.manage'
  | 'team.view'
  | 'team.manage'
  | 'portfolio.view'
  | 'portfolio.manage'
  | 'residents.view'
  | 'residents.manage'
  | 'finance.view'
  | 'finance.manage'
  | 'maintenance.view'
  | 'maintenance.manage'
  | 'maintenance.approve'
  | 'billing.view'
  | 'billing.manage'
  | 'data.export';

async function requireOrganisationAccess(
  actorId: string,
  organisationId: string,
  permission: OrganisationPermission,
): Promise<OrganisationAccess>;
```

The helper must:

1. load the organisation and active membership in one bounded query;
2. allow the owner through the owner policy;
3. reject pending, removed, suspended, and expired memberships;
4. evaluate the permission matrix and property scope;
5. return a typed access object containing organisation, actor membership, effective role, plan, and allowed property scope;
6. produce a stable `UNAUTHENTICATED`, `ORGANISATION_NOT_FOUND`, `FORBIDDEN`, or `ORGANISATION_SUSPENDED` error for API adapters;
7. never trust a role, organisation, or permission sent by the browser.

Add `getOrganisationScope(actorId)` for list pages and background jobs. Admin access must be explicit and auditable. Admin should use a separate support path with read-only-by-default behaviour, rather than being silently treated as an organisation member.

### 4.2 Service layer

Introduce organisation services under `src/lib/organizations/services/`.

- `portfolio.ts` for buildings, units, imports, listings, and archive operations;
- `residents.ts` for resident directory, tenancy assignments, notices, and resident exports;
- `finance.ts` for service charges, invoices, receipts, ledger, and owner statements;
- `maintenance.ts` for tickets, contractors, work orders, inspections, and approvals;
- `utilities.ts` for meters, readings, allocations, and bills;
- `billing.ts` for plans, checkout, invoices, renewal, and entitlement;
- `documents.ts` for document ownership, access levels, and download authorization;
- `audit.ts` for immutable organisation audit events.

Routes and server components call these services after authorization. Services accept an already-authorized `OrganisationAccess` object and repeat the organisation predicate in every query. This keeps a future job, action, or API route from bypassing tenancy checks.

### 4.3 Database security

Use a two-layer model.

1. Application authorization is the first release gate and is covered by route and service tests.
2. PostgreSQL RLS is the defense in depth layer for tables that can be accessed through Supabase or future services.

For RLS, establish a trusted request context. A server transaction sets a local tenant and actor context, for example `app.organisation_id` and `app.user_id`, after Clerk authentication. Policies then compare rows to that context and membership tables. The Prisma trusted role used for migrations and server operations must be documented separately from browser-facing Supabase roles.

RLS rollout order:

- `organisations`, `org_members`, `org_invites`;
- `buildings`, `units`, `property_imports`;
- `service_charges`, organisation invoices, maintenance tables, documents, utilities;
- organisation-linked listings and conversations;
- remaining indirect tables after relation coverage is verified.

Do not enable an RLS policy that can silently hide a record needed by a transaction. Add policy tests and run them against an isolated PostgreSQL database before staging.

## 5. Data model changes

All schema changes are additive first. Each migration must have a rollback or forward-repair procedure and a data-count report.

### 5.1 Organisation lifecycle

Add to `Organisation`:

- `slug` with a unique index for readable workspace URLs;
- `status` with `active`, `trialing`, `past_due`, `suspended`, and `closed`;
- `onboardingStatus` with `not_started`, `in_progress`, `ready`, and `complete`;
- `suspendedAt`, `suspensionReason`, and `closedAt`;
- `timezone` defaulting to `Africa/Lagos`;
- `currency` defaulting to `NGN`;
- `createdById` for provenance where the creator is not the billing owner;
- `dataRetentionUntil` for closed-account retention policy;
- `settings` JSON for non-sensitive workspace preferences.

Keep `planTier`, `maxUnits`, and `maxSeats` during the transition. They become a denormalised entitlement cache maintained by the billing service, with a scheduled parity check against the subscription plan.

### 5.2 Membership and invitations

Add to `OrgMember`:

- `invitedAt`, `acceptedAt`, `removedAt`, and `lastSeenAt`;
- `roleVersion` or `permissionsVersion` for cache invalidation;
- `updatedAt`;
- a check that active membership has a user ID;
- an index on `(user_id, status)` and `(org_id, status)`.

Use a separate organisation invitation model if the current member invite fields become difficult to audit. The existing invite token must be hashed at rest, single-use, expiry-bound, revocable, and linked to the inviting actor.

### 5.3 Organisation billing

Create a canonical `OrganisationBillingAccount` and `OrganisationBillingInvoice` pair, or extend `BillingAccount` and `BillingInvoice` with a nullable `organisationId` and a uniqueness rule that permits exactly one payer scope. The preferred implementation is the latter only if the existing billing code can be made type-safe without mixing user and organisation rules. Otherwise create the two new models.

Required fields:

- organisation ID;
- plan ID and cadence;
- status and lifecycle timestamps;
- Paystack customer ID and reusable authorization reference, encrypted at rest;
- current and next plan, revision, trial-used flag, auto-renew flag;
- invoice reference, quoted amount, VAT, currency, checkout URL, provider ID, paid/failed timestamps;
- idempotency key and webhook event ID;
- actor and request metadata for plan changes.

The organisation owner is the payer in v1. A later enterprise release may add a separate billing contact user.

### 5.4 Audit and support

Create `OrganisationAuditEvent` with organisation ID, actor ID, action, resource type, resource ID, before/after summary, request ID, IP hash, user agent summary, and timestamp. Do not store secrets or full sensitive documents in audit JSON.

Create a support access record for temporary admin access. Every support session must have a reason, approver, start/end time, read/write mode, and audit trail.

### 5.5 Consistency constraints

Add and validate indexes and constraints for:

- `(organisationId, buildingId, unitNumber)` or the equivalent building-local unit uniqueness;
- `(organisationId, email)` for resident and staff lookup where business rules require it;
- one active tenancy per unit where the product allows only one occupancy;
- one active organisation billing account;
- unique Paystack event IDs and invoice references;
- no unit, building, service charge, ticket, document, or utility record pointing to a parent from another organisation.

## 6. Estate-management product scope

### Release E0 — foundation

Deliver the workspace and security primitives before changing customer-facing workflows.

Acceptance criteria:

- an estate manager can create an organisation during onboarding;
- the owner sees only organisations they own or actively belong to;
- organisation context is visible in dashboard navigation and preserved across pages;
- all organisation API routes use the shared access service;
- cross-organisation reads and writes return 403 or 404 consistently;
- organisation status blocks writes when suspended or closed;
- every privileged mutation emits an audit event;
- no route derives organisation access from `User.role` alone.

Implementation tasks:

1. Add the access service, typed errors, permission matrix, and test fixtures.
2. Add a workspace resolver for `/dashboard/estate-manager/organizations/[organisationId]`.
3. Replace duplicated owner/member checks in organisation, facility, short-let, utility, finance, and command paths.
4. Add an organisation switcher backed by `GET /api/orgs`, with the active ID in the URL.
5. Add a safe default when an estate manager has no organisation. Route to onboarding, not an empty arbitrary workspace.
6. Add audit writes to organisation creation, member changes, imports, archive operations, billing changes, and exports.

### Release E1 — portfolio operations

Make the core estate workspace reliable for a real property-management team.

Acceptance criteria:

- a manager can create buildings and units within plan limits;
- bulk import supports preview, validation, idempotent commit, row-level errors, and audit records;
- units remain linked to the correct building and organisation after edits;
- listing publication is opt-in and does not expose private financial or resident data;
- archive actions preserve financial and audit history;
- documents are stored under organisation-scoped Cloudinary paths and downloaded only after authorization;
- dashboards show counts and reports for the active organisation only.

Implementation tasks:

1. Harden `/api/orgs/[id]/buildings`, units, imports, inventory listings, and portfolio routes.
2. Add a shared quota transaction that checks counts and writes atomically.
3. Make all list endpoints use pagination, deterministic ordering, and organisation indexes.
4. Add import idempotency and a maximum file size/row count per plan.
5. Add archive and restore flows with retention rules.
6. Add server-side cache tags that include the organisation ID and permission version.

### Release E2 — residents, tenancies, and finance

Deliver the recurring operating value that makes estate management a SaaS product.

Acceptance criteria:

- staff can invite or associate residents with units through a controlled workflow;
- residents see only their own tenancy and shared documents;
- the accountant can create service charges and receipts but cannot change staff roles;
- financial exports are organisation-scoped, permission-checked, and audited;
- all money values use integer kobo at payment boundaries and decimal/database-safe types internally;
- failed or reversed payments never grant access or mark a charge as settled.

Implementation tasks:

1. Define the tenancy state machine and ownership of tenant records.
2. Separate resident directory data from staff membership data.
3. Complete service-charge, invoice, receipt, ledger, and owner-statement services.
4. Add payment reconciliation and a daily exception report.
5. Add resident notification preferences and delivery logs.
6. Add export jobs for large portfolios rather than blocking API requests.

### Release E3 — maintenance and utilities

Acceptance criteria:

- residents can submit maintenance requests for their own unit;
- maintenance staff see only their permitted organisation/property scope;
- approval thresholds are enforced server-side before a work order is approved;
- contractors cannot see unrelated organisation data;
- utility meters and readings cannot be attached across organisation boundaries;
- all status transitions are validated and audited.

Implementation tasks:

1. Move facility permission logic behind the organisation access service.
2. Add work-order approval policy based on organisation settings and amount.
3. Add contractor invitation and least-privilege access.
4. Add utilities entitlement checks for Growth and Business plans.
5. Add operational dashboards and overdue-job notifications.

### Release E4 — organisation billing and entitlements

Acceptance criteria:

- the organisation owner can start a trial or checkout from the organisation billing page;
- plan, price, VAT choice, and limits are calculated server-side;
- Paystack callback and signed webhook are idempotent;
- a paid invoice and entitlement change commit together;
- renewals, failed payments, seven-day grace, cancellation, downgrade, and expiry follow one state machine;
- plan limits are enforced in the same transaction as the write they protect;
- existing data remains readable after downgrade, while new over-limit writes are blocked;
- the owner can download private invoices and receipts;
- billing support can reconcile a reference without granting access manually.

Implementation tasks:

1. Extract billing primitives from `src/lib/billing.ts` into a payer-scope-aware service.
2. Add organisation plan IDs to the plan catalogue and a plan parity test.
3. Migrate the estate manager pages and `/api/orgs/[id]/subscription` to the organisation billing service.
4. Replace `useOrganizationBilling` mock data with a private API backed by the database.
5. Add organisation-level cron renewal handling and event deduplication.
6. Add entitlement snapshots to the access context so every request uses the same revision.
7. Retire `OrgSubscription` only after migration reconciliation and a production observation window.

### Release E5 — launch hardening

Acceptance criteria:

- a new business can sign up, onboard, import, invite staff, subscribe, operate, and export data without support intervention;
- a tenant cannot read another tenant's records using IDs, pagination, sort, filters, or exports;
- a removed member loses access immediately;
- a failed renewal does not delete customer data;
- restore from backup is rehearsed;
- support can identify billing, access, and webhook failures using request IDs and audit events.

Implementation tasks:

1. Add production smoke tests and a seeded staging tenant.
2. Run a security review focused on IDOR, broken function-level authorization, file access, webhooks, and exports.
3. Enable RLS policies in staging, run parity tests, then enable in production.
4. Verify cron, webhook, alerting, backups, and incident runbooks.
5. Pilot with three to five estate businesses before general availability.

## 7. Route and code migration order

Use this order to reduce the blast radius.

1. `src/lib/organizations/access.ts`, permission definitions, typed errors, and fixtures.
2. `src/app/api/orgs/route.ts` and `src/app/api/orgs/[id]/route.ts`.
3. Members and invitations.
4. Buildings, units, property imports, inventory listings, and portfolio.
5. Tickets, inspections, work orders, contractors, and maintenance exports.
6. Service charges, ledger, financials, invoices, and reports.
7. Tenants, tenancies, utilities, and short-lets.
8. Conversations, notifications, documents, owner invites, and agreements.
9. Subscription API, dashboard, checkout, callback, webhook, and renewal cron.
10. Remaining estate-manager dashboard routes and any shared routes that query organisation-linked records.

For each route, use the same checklist.

- Identify the organisation ID source.
- Call `withAuth` with the minimum global role guard, then `requireOrganisationAccess` with the organisation permission.
- Apply the organisation predicate to every read, update, delete, and relation lookup.
- Check feature and quota entitlement before a write.
- Use a transaction for parent validation plus child mutation.
- Write an audit event for sensitive mutations.
- Return a stable error shape and private cache headers.
- Add an allow test, cross-tenant denial test, removed-member test, and plan-limit test.

## 8. Billing and entitlement design

### 8.1 Plans

Use the existing estate catalogue as the initial commercial baseline.

| Plan | Monthly | Estates | Buildings | Units | Residents | Seats | Key capability |
|---|---:|---:|---:|---:|---:|---:|---|
| Free | ₦0 | 1 | 3 | 15 | 25 | 2 | resident directory and basic tickets |
| Starter | ₦25,000 | 2 | 15 | 75 | 150 | 4 | imports, billing reminders, maintenance workflows |
| Growth | ₦60,000 | 5 | 50 | 250 | 750 | 10 | utilities, short-lets, advanced reports |
| Business | ₦150,000 | 10 | 100 | 500 | 1,500 | 25 | dedicated onboarding and enterprise support |

The plan catalogue remains the server-side source of truth. Database plan rows, UI copy, entitlement names, and SQL quota functions must pass a parity test. Larger portfolios require an approved enterprise configuration with a documented limit.

### 8.2 State machine

```text
trialing -> active -> past_due -> active
                         |             |
                         v             v
                    cancelled      expired/free
```

Required invariants:

- one active or trialing subscription per organisation;
- one pending checkout per organisation;
- webhook events are idempotent by provider event ID and invoice reference;
- the callback verifies status with Paystack and never trusts browser amount or plan;
- the renewal worker never charges an organisation outside the allowed grace and revision;
- downgrade is scheduled only after a usage check and rechecked before renewal;
- cancellation preserves access through the paid period;
- expiry changes entitlements and leaves records intact.

### 8.3 Quotas

Create `src/lib/organizations/entitlements.ts` with `getOrganisationEntitlements` and `requireQuota`. Counts must be organisation-scoped and use the same transaction as the write. Return machine-readable errors such as `PLAN_LIMIT:units:15` so the UI can offer an upgrade without guessing.

Track usage metrics for estates, buildings, units, residents, seats, listings, active maintenance work orders, document storage, and monthly exports. Start with the catalogue metrics and add operational metrics only when the product exposes them.

## 9. Onboarding and customer journey

The estate-manager journey should be:

1. Clerk sign-up and role selection.
2. Create organisation with name, business type, state/LGA, contact, and timezone.
3. Select Free or start the paid trial.
4. Invite staff or skip.
5. Import buildings and units using preview and validation.
6. Configure resident, service-charge, maintenance, and notification settings.
7. Verify the first building and publish selected listings if desired.
8. Reach an onboarding completion checklist and dashboard.

Persist onboarding progress on the organisation, not only in browser storage. Every step is resumable and idempotent. A failed import must not create a partially committed portfolio unless the user explicitly accepts the valid rows.

## 10. Testing strategy

### Unit tests

- permission matrix by role, action, and property scope;
- organisation status transitions;
- plan catalogue parity and annual price calculation;
- quota and downgrade rules;
- billing state machine and idempotency keys;
- resident-to-tenancy visibility;
- document access level calculation.

### API and service tests

For every organisation endpoint, test:

- owner success;
- permitted member success;
- member with insufficient permission denied;
- pending or removed member denied;
- user from another organisation denied;
- organisation ID mismatch between parent and child denied;
- admin support path explicitly logged;
- plan limit rejected without a partial write;
- duplicate mutation idempotently handled where applicable.

### Database and RLS tests

- seed two organisations with identical building, unit, resident, and invoice shapes;
- run all reads and mutations under each actor context;
- assert no cross-tenant rows appear in lists, counts, search, exports, or error payloads;
- assert direct foreign-key substitution cannot cross the boundary;
- assert the trusted server role and browser-facing roles have the intended privileges.

### End-to-end tests

Use Playwright against an isolated staging database for:

- sign-up to organisation creation;
- invite and accept staff member;
- import portfolio;
- create charge and receipt;
- resident maintenance request;
- failed and successful Paystack test payment;
- renewal, cancellation, expiry, and downgrade;
- organisation switcher and multi-organisation user;
- data export and account closure.

Run the existing billing tests together with organisation subscription tests. The required build gate remains `npx prisma generate && next build`.

## 11. Observability and operations

Add structured logs with request ID, organisation ID, actor ID hash, route, action, result, and duration. Never log tokens, raw payment authorizations, NIN/BVN data, or document URLs that grant access.

Create alerts for:

- webhook signature failures and duplicate-event spikes;
- renewal failures and pending invoices older than one hour;
- quota function errors;
- RLS policy errors;
- organisation access denials above baseline;
- import failure rate and queue age;
- email/SMS delivery failures;
- database connection pool saturation.

Operational runbooks must cover webhook replay, failed renewal reconciliation, member lockout, accidental publication, data export, account closure, backup restore, and suspected cross-tenant exposure. A suspected isolation incident is a severity-one event with immediate access-log preservation and subscription suspension only where necessary to contain harm.

## 12. Migration and rollout plan

### M0 — inventory and freeze

- Generate a report of every organisation, member, building, unit, listing, service charge, ticket, document, utility, invoice, and subscription row.
- Identify orphaned rows and records with conflicting organisation links.
- Freeze new organisation-specific schema changes while the access inventory is reviewed.
- Record the current billing owner and paid-through date for every estate account.

### M1 — additive schema

- Apply lifecycle, membership, billing, and audit migrations.
- Backfill slugs, statuses, timezone, and organisation links in small batches.
- Add indexes concurrently where PostgreSQL supports it.
- Validate counts and foreign-key consistency before enabling new code paths.

### M2 — dual-read and shadow checks

- Read entitlements from the new organisation billing service while comparing results with the legacy user-level path.
- Run access helper checks in shadow mode and log disagreements without changing responses.
- Reconcile `OrgSubscription`, `BillingAccount`, invoices, and Paystack references.

### M3 — staging cutover

- Enable new organisation billing for seeded and pilot accounts.
- Run the complete cross-tenant, billing, RLS, and end-to-end suite.
- Exercise backup restore and webhook replay.

### M4 — production pilot

- Migrate three to five estate businesses.
- Monitor billing, access denials, imports, and support tickets for at least one renewal cycle.
- Keep a reversible feature flag for organisation billing and a read-only legacy reconciliation view.

### M5 — general availability

- Enable new onboarding for all estate managers.
- Disable creation of new legacy organisation subscriptions.
- Retain legacy reads for historical receipts until the retention period ends.
- Remove legacy billing code and `OrgSubscription` only after a signed reconciliation report.

## 13. Delivery sequence and gates

Assuming one developer familiar with the codebase and one QA/security reviewer, use the following sequence. Estimates are working days and exclude waiting for external credentials or customer decisions.

| Milestone | Scope | Estimate | Gate |
|---|---|---:|---|
| 0 | inventory, threat model, fixtures, migration design | 3–4 | no unresolved orphan or owner-scope issue |
| 1 | access service, permission matrix, organisation lifecycle | 5–7 | cross-tenant API suite passes |
| 2 | portfolio and import hardening | 6–8 | two-tenant RLS and import tests pass |
| 3 | residents, tenancy, finance | 8–12 | accounting and resident visibility review passes |
| 4 | maintenance, utilities, documents | 7–10 | workflow and file-access review passes |
| 5 | organisation billing and entitlements | 8–12 | Paystack test lifecycle and reconciliation pass |
| 6 | onboarding, analytics, operations, pilot | 6–9 | staging smoke test, restore rehearsal, and security sign-off |

Estimated implementation range is 43–62 working days for the estate-management SaaS foundation. The range assumes existing UI components and APIs are reused. White-label domains, separate enterprise billing contacts, and a full marketplace-to-SaaS cross-sell are outside this first release.

## 14. Definition of done for estate-management SaaS v1

The release is ready when all of the following are true.

- Every private estate record has a verified organisation path.
- Every organisation endpoint uses central access and entitlement services.
- Cross-tenant tests pass for reads, writes, exports, files, search, and pagination.
- Free, Starter, Growth, and Business limits are enforced atomically.
- Organisation billing is the canonical estate payer path.
- Paystack callback, webhook, renewal, grace, cancellation, expiry, and receipt flows are tested in staging.
- Membership invitation, removal, scope changes, and role changes are audited.
- Resident access is isolated from staff access.
- RLS policies are enabled and tested for the agreed table set.
- Backups, restore, monitoring, support access, and incident runbooks are verified.
- `npx prisma generate && next build`, lint, unit tests, API tests, and end-to-end smoke tests pass.
- Pilot customers complete onboarding and one real operating cycle without manual database edits.

## 15. Recommended first implementation slice

Start with Milestone 0 and Milestone 1. The first code change should be the shared organisation access contract plus its fixtures, followed by migration of `/api/orgs`, organisation members, buildings, and units. This creates a secure seam that the remaining estate modules can adopt one by one. Billing should be migrated after access and portfolio ownership are stable, because subscription limits only have commercial meaning when the underlying organisation counts are trustworthy.

