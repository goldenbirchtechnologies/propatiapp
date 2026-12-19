# Connected portals and workspaces audit

The first implementation uses one Next.js app, Clerk, Prisma/Postgres and the existing API. The public entry points are [Homes](https://propati.ng/homes) for sales and [Rentals](https://propati.ng/rentals) for long-term rentals. These are canonical URL targets. Deployment is separate from the branch changes.

See the [resource authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) for the server checks, regression tests and remaining release gates.

## Baseline

- Worktree: `C:\Users\USER\Documents\NEWPROPATI-ecosystem`
- Branch: `codex/propatibox-ecosystem`
- Baseline commit: `507227d5`
- Existing project: `C:\Users\USER\Documents\NEWPROPATI-win`

The baseline was created from the committed `main` snapshot. The existing project has separate uncommitted subscription, test, temporary-log and configuration changes; those changes were deliberately not copied into this worktree.

## Executive finding

PropatiBox already contains most of the business domains described by the proposed ecosystem. The safest transformation is therefore a progressive modular migration, not a greenfield rebuild and not an immediate split into nine independently deployed applications.

The initial target should be:

```text
One Next.js application
One Clerk identity system
One Prisma/Postgres data layer
One shared API/service boundary
Existing role workspaces preserved
Portal-specific public experiences added progressively
```

Independent deployment boundaries should be introduced only after a portal has a proven independent product boundary, traffic profile or operational need.

## Confirmed repository scale

| Area | Current baseline |
|---|---:|
| App files under `src/app` | 1,274 |
| Public page files | 25 |
| Dashboard page files | 311 |
| API route files | 454 |
| Prisma models | 156 |
| Prisma enums in `prisma/schema.prisma` | 96 |
| Tracked SQL files under `prisma/` | 82 |
| Active `prisma/migrations/*/migration.sql` files | 63 |
| Existing dashboard areas | tenant, landlord, agent, estate-manager, admin, accountant, wallet, verification |

This is already a large product surface. Duplicating it into portal applications would create substantial regression and authorization risk.

## Existing capabilities that can be reused

The current codebase already has:

- Public listing, search, comparison, saved-listing, agent-directory and verification experiences.
- Tenant, landlord, agent and estate-manager dashboard areas.
- Organisation and membership records through `Organisation` and `OrgMember`.
- An active organisation context and organisation switcher.
- Estate portfolio, building, unit, listing and bulk-import workflows.
- Canonical `Property`, `Unit`, `Listing`, `Application`, `Agreement`, `Booking`, `Transaction`, `Document`, `Conversation`, `Notification` and maintenance records.
- Payments, wallets, Paystack, agreements, stamp-duty, Cloudinary, messaging, notifications and verification services.
- Workspace navigation definitions and role-specific dashboard shells.

The existing estate-manager organisation model is the strongest foundation for future workspace-aware access. It should be extended rather than replaced.

## Current architecture constraints

### Authentication

The project uses Clerk, not Supabase Auth:

- `@clerk/nextjs` is installed.
- Authentication middleware is in `src/middleware.ts`.
- `src/lib/auth.ts` provisions and resolves Prisma users from Clerk.
- `getRoleRedirectPath()` is the existing role-to-route authority.
- Clerk webhooks and public metadata are already part of the integration.

Clerk remains the identity provider. Supabase/Postgres remains the data layer.

### Role and workspace model

The Prisma `User` model currently has a singular `UserRole` value, while the database already contains organisation membership records. A true universal workspace system will require a deliberate evolution toward:

```text
User
Organisation / Workspace
OrgMember / WorkspaceMember
WorkspacePermission
WorkspaceProperty or equivalent scoped access
```

The current `User.role` should remain as a compatibility/default role during migration. It must not be replaced casually because route redirects, API guards and onboarding currently depend on it.

### Framework/version documentation drift

The package declares Next.js `^15.5.19` and the lockfile resolves `15.5.19`. Some older documents describe Next.js 14 and a dashboard route group. This branch uses `src/app/dashboard` with a thin root layout and role checks in nested layouts and pages.

### Database and RLS

The application uses Prisma migrations and direct Prisma access. There is no root `supabase` directory in this baseline. Supabase is the hosted PostgreSQL provider, but authorization must not be assumed to come automatically from Supabase RLS when server routes query through Prisma. Server-side resource authorization remains mandatory and must be audited route by route.

## Recheck of historical findings

[Master findings](MASTER_FINDINGS.md) describes a July snapshot. The following results distinguish the baseline from this branch's changes.

| Area | Baseline at `507227d5` | First implementation |
| --- | --- | --- |
| Roles | The cited onboarding and profile routes already excluded self-promotion to admin. Both Clerk creation handlers could still overwrite a stored role on replay. | One initial role rule, guarded signup assignment, admin-only subsequent role changes, webhook replay protection and disabled-account checks. |
| Dashboards | The five entry pages or their role layouts and the shared role layout already checked Prisma roles. | Existing dashboard URLs and redirect authority retained. Workspace choices exclude revoked or duplicate memberships. |
| Organisation and agent access | Ticket creation already checked action and listing scope. Ledger and agent application filters could replace server constraints. | Workspace resolution shared by property and ledger checks. Listing filters only narrow authorised results. |
| Payments | Initiation already compared tenant, listing and owner before gateway initialization. Confirmation locked transactions and guarded replays, but a missing wallet could be skipped. | Link checks now run again at the database write. A stale link rolls back the pending payment. Wallet creation and credit run in one transaction. |
| IDs and build | The common record validator accepts CUID and UUID. The cited auto-pay component parses without JSX errors. | Route-specific validators still need review. A successful syntax check is only one part of the build. |

Escrow remains a gate for financial expansion. The ledger-only and transfer-based handlers still have different contracts. Reconcile account ownership, payout amount, provider confirmation and retry semantics before exposing release actions in any portal. Review each additional organisation operation against the [authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) before connecting it to the switcher.

## Recommended target architecture

### Public product surfaces

Start with one canonical public domain and clear product sections:

```text
propati.ng                 Main brand and ecosystem entry
propati.ng/homes           Property discovery and sales marketplace
propati.ng/rentals         Rental discovery and applications
propati.ng/shortlets       Short-stay experience when its booking flow is ready
```

Subdomains can be added later when authentication, SEO ownership, analytics and deployment boundaries are proven.

### Authenticated workspaces

Preserve the existing workspaces:

```text
/dashboard/tenant
/dashboard/landlord
/dashboard/agent
/dashboard/estate-manager
/dashboard/admin
```

Add workspace context and organisation-aware permissions incrementally. Do not replace these dashboards with portal landing pages.

### Shared modules initially

Finance, Legal, Services and AI should initially be shared authenticated modules. They can become independent portals later if they gain their own users, workflows and commercial justification.

### Canonical data ownership

Maintain one authoritative record for each major entity:

```text
Property → Unit → Listing
                    ├── Rental application → Tenancy / Agreement
                    └── Shortlet reservation
```

Payments, documents, messaging, maintenance and notifications should reference those records rather than create portal-specific copies.

## Migration sequence

### Phase 0 — Audit and baseline

- Preserve the current project and uncommitted work.
- Inventory routes, models, migrations, integrations and environment names.
- Confirm current build/test status in a properly configured staging environment.
- Establish the domain and authentication decisions.

### Phase 1 — Security and authorization foundation

- Remove role self-promotion paths.
- Establish one server-side role source of truth.
- Normalize role guards and resource-level checks.
- Add regression tests for organisation boundaries and admin access.
- Resolve payment integrity and webhook idempotency issues before expanding financial surfaces.

### Phase 2 — Domain boundaries without deployment splitting

- Group existing services by domain: properties, listings, rentals, shortlets, management, payments, legal, services and messaging.
- Introduce shared service interfaces only where duplication exists.
- Keep the existing Next.js app and Prisma boundary.
- Add portal metadata/configuration without moving all routes at once.

### Phase 3 — Portal experience migration

- Build the main ecosystem entry and Homes experience.
- Separate Rentals as a coherent public flow.
- Preserve all dashboard routes and deep links.
- Add contextual links that carry validated property, listing, application, tenancy or reservation IDs.

### Phase 4 — Workspace evolution

- Extend existing organisation membership into explicit workspace context.
- Add a universal workspace switcher only after permission semantics are defined.
- Keep `getRoleRedirectPath()` as the compatibility/default redirect authority until the new model is proven.

### Phase 5 — Selective deployment separation

Split a portal into an independent application only when its routes, release cadence, ownership, runtime requirements and security boundary justify the cost.

## Accepted architecture

1. Keep Clerk as the identity provider.
2. Use `propati.ng` as the canonical brand domain unless a different domain is explicitly chosen.
3. Begin with one application and one shared backend boundary.
4. Treat Homes and Rentals as the first public product surfaces.
5. Treat Finance, Legal, Services and AI as modules initially.
6. Preserve the current four customer dashboards and admin Control Centre.
7. Fix the known authorization and payment-critical issues before broad portal migration.

## First implementation on the isolated branch

1. The [portal registry](../src/lib/portal-registry.ts) defines the canonical origin, public entries, existing paths and module status. Shortlets retains `/properties/short-let` during its pilot.
2. The [authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) maps resources to principals, scope checks and tests.
3. Regression tests cover role mutation, Clerk retries, organisation and agent isolation, payment binding and settlement.
4. The [workspace resolver](../src/lib/workspace-context.ts) reuses `Organisation` and `OrgMember`. The existing organisation selector remains a preference.
5. The [shared discovery component](../src/app/(public)/_components/discovery-portal.tsx) uses the existing marketplace and `GET /api/listings`. The homepage, header and category picker link to `/homes` and `/rentals`. Existing `/properties`, `/properties/buy`, `/properties/rent`, listing detail links and dashboard routes remain available.

This slice requires no database migration, provider change, new deployment or copy of a listing record. Validate real sessions, cross-organisation data and payment retries in staging before a wider rollout.

## Phase 2 implementation

The [portal registry](../src/lib/portal-registry.ts) now maps each product surface to the domains it uses. It supplies the marketplace category, URL and API listing type for Homes, Rentals and the Shortlets pilot. The registry contains only metadata. A portal's presence in the registry grants no access.

The modules below share rules between existing handlers and dashboards. They use the existing Prisma client. Routes still handle authentication, request validation, rate limits and response formats. The service-specific checks in the [authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) still apply.

| Domain | Rule shared by existing callers |
| --- | --- |
| [Properties](../src/lib/domains/properties.ts) | Keep each organisation paired with its assigned listings when filtering registry links and occupied units. |
| [Listings](../src/lib/domains/listings.ts) | Apply the public listing criteria to searches and counts. Comparison uses the same ID normalization and cap as the browser. |
| [Rentals](../src/lib/domains/rentals.ts) | Use the same agent review permissions in the dashboard and API. Restrict manager notices to assigned listings. |
| [Shortlets](../src/lib/domains/shortlets.ts) | Treat check-in as inclusive and check-out as exclusive. Discovery and reservation quotes reject impossible dates and stays outside 1–365 nights. The booking transaction checks availability again and uses the quoted total. |
| [Management](../src/lib/domains/management.ts) | Resolve current grants from ownership, membership status, revocation, role and listing assignments. Current and selected invitations snapshot listing IDs. Future access follows the invitation settings. |
| [Payments](../src/lib/domains/payments.ts) | Separate overview visibility, statement permission and ledger access. The portal introduces no payout action. |
| [Legal](../src/lib/domains/legal.ts) | Filter agreement options, tenant suggestions and the estate agreement list by the manager's actual portfolio. |
| [Services](../src/lib/domains/services.ts) | Require the specific maintenance permission for each action on individual tickets and collections. |
| [Messaging](../src/lib/domains/messaging.ts) | Apply organisation and listing scope before inbox pagination. Recheck managed conversations against current access even if the manager is named in an older thread. |

## Phase 3 implementation

The [home directory](../src/app/(public)/_components/portal-directory.tsx) links to Homes, Rentals, the Shortlets pilot and the current dashboard. The header reads the signed-in account's destinations from `/api/auth/me`. The existing `/dashboard` entry still resolves the default dashboard. No dashboard routes moved.

| Starting point | What the visitor can do |
| --- | --- |
| `/homes` or `/properties/buy` | Search sales by house, land or title review. A sale detail opens the mortgage calculator with a listing ID. The server checks the current public price. Within the calculator's ₦1m–₦500m range it starts with an editable 20% deposit. An unavailable price leaves manual entry available. |
| `/rentals` or `/properties/rent` | Filter by monthly or annual rent and availability. A tenant can apply or open their existing application and tenancy agreement. A landlord can open the property they own. |
| `/properties/short-let` | Carry dates and party size into the listing. An existing guest can open their current reservation. Availability and price still require a fresh quote. |

Switching between Homes and Rentals carries location, search terms, property type, bedroom and bathroom counts and the verified filter. Prices and market-specific filters reset. [Listing links](../src/components/properties/discovery-links.ts) preserve the originating public or tenant search, including filters, sort and page. A supported sign-in return opens the selected form for review. The visitor still submits it explicitly.

[Contextual links](../src/lib/portal-context.ts) come from server queries scoped to the authenticated account and listing. The destination checks access independently. See the [authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) for the checks and regression suites. No schema migration, new payment flow or deployment split is required.

Before rollout, check the journeys against published inventory with signed-in staging accounts. Confirm that switching accounts clears private links, and review the Hausa, Igbo and Yoruba copy with native speakers. The Shortlets pilot and escrow release gates remain unchanged.

## Phase 4 implementation

Open **Switch workspace** from the dashboard account menu or the estate header. The [workspace directory](../src/app/dashboard/workspaces/page.tsx) at `/dashboard/workspaces` lists organisations the account owns and those it has actively joined. Each organisation appears once, with its local role. The personal dashboard remains reachable through [getRoleRedirectPath](../src/lib/auth.ts).

1. Select an organisation. The URL carries one `orgId`. The server checks membership again and builds a [read-only overview](../src/lib/workspace-overview.ts). It shows permitted counts for properties, open maintenance requests, ledger entries and signed rental agreements. Only a portfolio grant reveals recent property titles. Public listing links still use the existing publication checks.
2. Eligible estate managers can choose **Open estate dashboard**. The [server action](../src/app/dashboard/workspaces/actions.ts) checks the signed-in account and current organisation before saving a session cookie scoped to `/dashboard`. Other roles can use the shared overview without gaining estate-manager routes.
3. The [estate layout](../src/app/dashboard/estate-manager/layout.tsx) resolves the preference against current memberships. A changed account ignores the previous account's choice. An invalid or revoked selection sends the user to the directory to choose again or reset. The old shared local-storage value is ignored. The provider remounts on account or organisation changes and refreshes from the server.

The workspace URL controls the shared overview. The cookie only sets the estate default in this browser session. Other tabs may display their previous selection until navigation or refresh. Existing resource requests still pass their explicit organisation ID and apply their own checks. The platform role, dashboard paths, Clerk account and database schema are unchanged.

### Migration and staging checks

- Review existing manager grants before release. A selected property assignment allows the assigned listing views when the appropriate permission is present. Older whole-registry handlers require whole-portfolio access. Team administration and organisation edits require ownership or organisation-wide management rights. See the [authorization matrix](RESOURCE_AUTHORIZATION_MATRIX.md) for the detailed rules.
- Test an owner without a member row, an account with two different memberships, a selected-property manager, a maintenance member, an accountant and a user with no organisations. Remove a member between opening the directory and submitting the selection. Check two browser tabs, two accounts in one browser and replay of an accepted or revoked invitation.
- Review the new copy in all four languages. Verify switching with real Clerk sessions and populated staging organisations before rollout. No deployment split or payment release was introduced.

## Phase 5 implementation — deployment decision

**Keep one Next.js deployment on `propati.ng`.** Homes and Rentals can change independently at their entry pages. Their search, listing detail, authentication and downstream workflows still change together. The repository shows no separate release owner, runtime requirement or access boundary that warrants a second application today.

| Surface | Current ownership and reason to keep it here |
| --- | --- |
| Main | The site owns `/`, shared search at `/properties`, listing details, sign-in and the public sitemap. |
| Homes | `/homes` and `/properties/buy` share the marketplace and sale inventory. They hand off to listing details, comparison and the calculator. |
| Rentals | `/rentals` and `/properties/rent` use the same marketplace. Tenant applications, agreements and messages use the current account and API. |
| Shortlets | Keep the `/properties/short-let` pilot with the existing availability, quote and booking checks. |
| Management | Keep the portfolio, five role dashboards and `/dashboard/workspaces` under the same Clerk session, MFA and membership checks. |
| Finance | The dashboard and API own payments, callbacks and reconciliation. Keep one settlement path and the existing escrow hold. |
| Legal | Signed documents and agreements rely on the same identities, tenancies and resource permissions. |
| Services | Maintenance requests depend on membership, assigned properties and action-specific grants. |
| AI | Planned. There is no independent route or measured workload to deploy. |

### Evidence and limits

- The [CI workflow](../.github/workflows/ci.yml) builds one app. The [Vercel configuration](../vercel.json) schedules subscriptions and Paystack reconciliation in that project. The [middleware](../src/middleware.ts) and server-side checks apply across the site.
- Of the last 100 commits ending at `507227d5`, nine touched `src/app/(public)/properties/`, `src/components/properties/` or `src/app/api/listings/`. Seven of those nine also touched `src/app/dashboard/`. This measures shared changes in the existing marketplace. The new portal entries have no separate release history in that sample.
- The Phase 5 production manifest contains 829 distinct routes. All 766 dashboard and API source entries were present. The new [sitemap](../src/app/sitemap.ts) and [robots file](../src/app/robots.ts) now resolve at the site root. The sitemap publishes 11 canonical pages on `propati.ng`. It omits aliases, the Shortlets pilot and authenticated routes.
- Both the Phase 4 and Phase 5 manifests listed 15 JavaScript files for each of Homes and Rentals. They shared 14 files, or 889,101 of 892,133 uncompressed bytes per entry, including framework code. This measures shared build output. It cannot establish request volume, browser transfer size or the cost of operating either surface.
- The repository supplies no per-portal production latency, incident, cost or release data. Use the [deployment checks](DEPLOYMENT.md#portal-release-checks) to record each build's inventory and verify a staging candidate.

### When to revisit

Reopen the decision when a portal has a named release and incident owner, a stable route set and API contract, evidence of blocked independent releases or a distinct runtime need, and a reviewed security boundary. Use release history, route-level latency, error rates and operating costs to compare the benefit with an extra deployment. Document how sign-in, cache isolation, workspace checks and rollback will work before sending traffic.

If discovery qualifies first, trial one read-only entry on staging behind its existing path. Preserve its aliases, canonical URL, query parameters and sign-in return. Keep account pages, APIs, provider callbacks, migrations and schedules on the original application. Compare the two versions with the same inventory and accounts. Rehearse restoring the original route before a limited rollout. Stop on any access mismatch, broken handoff or regression against the agreed service targets.
