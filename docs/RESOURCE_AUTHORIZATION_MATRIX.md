# Portal and workspace authorization

This matrix covers the first Homes and Rentals release and the existing services it touches. It is a guide to the listed entry points. A separate review is required for other handlers, exports and background jobs.

## Where authority comes from

1. Clerk authenticates the session. [API authentication](../src/lib/api-auth.ts) resolves its Clerk ID to an active, unbanned Prisma account. A privileged platform route passes an explicit role list to `withAuth`.
2. [Account provisioning](../src/lib/account-role.ts) accepts a customer role from server-managed public metadata at creation and defaults to tenant. The signup redirect may finish the initial choice only for a new tenant awaiting onboarding. A repeated Clerk event never changes a stored role.
3. [Dashboard routing](../src/lib/auth.ts) uses `getRoleRedirectPath`. A dashboard URL, [portal audience](../src/lib/portal-registry.ts), subscription or local storage preference grants no rights.
4. [Workspace resolution](../src/lib/workspace-context.ts) loads the requested organisation by ID and checks ownership or the signed-in account's active, unrevoked membership in that organisation. A missing organisation returns 404. A missing, pending, removed or revoked membership returns 403. The resolver never falls back to a different organisation. Admin override requires an explicit resource policy.
5. Each handler applies the resource and action checks below. An ID from a query string can only narrow the permitted records. Apply the same constraints to rows, counts, totals, downloads and writes. Server-side Prisma queries require these checks even on Supabase.

## Access by resource

| Resource and action | Who can act | Scope and enforcement |
| --- | --- | --- |
| Public discovery and comparison | Visitors and signed-in users | [Listing search](../src/app/api/listings/route.ts) uses the public listing rules. Homes searches sales and Rentals searches rent. [Comparison](../src/lib/comparison-server.ts) resolves listing IDs again. |
| Mortgage estimate from a listing | Visitors and signed-in users | [Sale lookup](../src/lib/portal-context.ts) accepts one CUID or UUID. It checks active, unexpired sale inventory and publication criteria, then returns only ID, title and price. Marketing overrides require approval and publication. |
| Personal links on a listing | Current tenant, guest or property owner | [Listing detail](../src/app/api/listings/%5Bid%5D/route.ts) checks visibility first. [Link queries](../src/lib/portal-context.ts) pair the listing with the signed-in tenant for applications and agreements, the guest for bookings, or the owner for properties linked directly or through a space. Query parameters cannot supply these relationships. The listing and account responses use private, no-store caching. Destination pages still check the record and actor. |
| Saved listings | Signed-in account | [Save and remove](../src/app/api/listings/%5Bid%5D/save/route.ts) use the authenticated user ID and listing ID together. |
| Profile and signup | Account holder | [Profile](../src/app/api/users/me/profile/route.ts) accepts profile fields only. [Role confirmation](../src/app/api/onboarding/role/route.ts) cannot reassign an account. [Initial signup](../src/app/onboarding/page.tsx) requires the pending tenant state at write time. |
| Account role change | Active platform admin | [Admin PATCH](../src/app/api/admin/users/%5Bid%5D/route.ts) and [change-role POST](../src/app/api/admin/users/%5Bid%5D/change-role/route.ts) use the admin guard, validated role and audit log. The general user PATCH endpoint does not write roles. |
| Workspace directory and selection | Signed-in account | [Directory](../src/lib/workspace-context.ts) selects owned organisations and current memberships. The server resolves a chosen ID again. There is no automatic admin override. [Estate selection](../src/app/dashboard/workspaces/actions.ts) also requires the same account and the estate-manager platform role. The command dashboard accepts owners, managers and maintenance members. |
| Scoped organisation listings | Owner or active member with portfolio permission, plus the existing explicit registry admin override | [Listing rows, counts and status summaries](../src/app/api/orgs/%5Bid%5D/listings/route.ts) use the same organisation and assignment. Adding requires ownership of the listing and authority over the organisation. A delegated manager can detach only a listing in scope with `manage_property_operations`. |
| Whole property registry | Owner or active member with whole-portfolio visibility for reads. Owner or organisation-wide operational manager for changes. Explicit platform admin override | [Property access](../src/lib/org-property-access.ts) denies snapshot-only grants to handlers that operate across a whole organisation. Each handler must bind its building or unit to the organisation. |
| Organisation settings and team | Owner or active manager with whole-organisation scope and `manage_property_operations`, subject to platform role checks | [Member administration](../src/app/api/orgs/%5Bid%5D/members/route.ts) restricts delegation of manager and accountant access to the owner. The dedicated manager invitation handlers retain their explicit platform-admin policy. Role changes clear prior grants. Removing a seat revokes outstanding tokens. [Acceptance](../src/app/api/orgs/%5Bid%5D/invite/accept/route.ts) checks the recipient, token, organisation, pending state, revocation and expiry again at write time. |
| Applications | Applicant, landlord, assigned agent, estate manager or admin | The [agent dashboard and API](../src/lib/domains/rentals.ts) combine active property and listing assignments. Manager reads and notices use the organisation owner or a current manager grant for the listing. Direct listing ownership remains valid. Review action grants before adding new mutations. |
| Estate agreements | Landlord, organisation owner or active manager in scope | The [agreement dashboard and draft options](../src/lib/domains/legal.ts) use the same organisation and listing pairs for agreements, listing choices and tenant suggestions. [Record checks](../src/lib/org-scope.ts) use the same listing predicate as applications. Signing and workflow rules apply separately. |
| Short stays | Guest, listing owner, authorised agent or admin | [Bookings](../src/app/api/bookings/route.ts) scopes lists to the guest, owned listing or agent assignment. Checkout rechecks booking, guest, listing, pending state and total. Shortlets stays in pilot. |
| Maintenance | Owner or active manager or maintenance member with the action grant | [Maintenance permissions](../src/lib/facility/org-access.ts) check view, create, assign, update and resolve separately. [Ticket creation](../src/app/api/orgs/%5Bid%5D/tickets/route.ts) verifies the final listing against the organisation and validates tenant and assignee. |
| Organisation ledger | Owner, active accountant or active manager with `view_payments` | [Ledger](../src/app/api/orgs/%5Bid%5D/ledger/route.ts) intersects organisation listings with assigned listing IDs and the optional requested ID. Manager snapshots use `OrgMember.propertyIds`, which stores listing IDs. Future scope follows the existing invitation convention. Legacy accountants with an empty current snapshot retain organisation-wide access. An empty selected snapshot grants nothing. Unit exports remain in the same scope. No implicit admin override. |
| Estate finance overview and statements | Organisation owner, authorised member or explicit platform admin | The [overview permission check](../src/lib/domains/payments.ts) is shared by the command dashboard and financial reports. Statements also require the applicable plan and `view_financial_statements` for members. |
| Agreement checkout | Authenticated payer matching the agreement tenant | [Payment initiation](../src/app/api/payments/initiate/route.ts) checks the listing, landlord and amount before gateway initialization. The transaction rechecks parties, listing and eligible agreement status when linking. Caution requires a fully signed agreement. |
| Payment settlement | Signed Paystack webhook or server-verified callback | [Confirmation](../src/lib/confirm-paystack-payment.ts) locks the payment, checks currency and minor units, and stops repeated credits. Wallet provisioning and ledger writes share the transaction. A settlement error must propagate to the webhook for retry. |
| Conversations | Authorised participants, organisation owners or scoped managers with `view_communications` | [Inbox queries](../src/lib/domains/messaging.ts) bind each grant to its organisation. [Conversation access](../src/lib/conversation-access.ts) rechecks the estate manager's current grant for organisation and booking threads. A historical participant entry cannot restore revoked access. Direct personal threads keep participant access. |
| Documents and notifications | Uploader or recipient | [Document list](../src/app/api/documents/route.ts) uses the uploader ID. [Notifications](../src/app/api/notifications/route.ts) restrict reads to the recipient and creation to admins. Check the underlying resource again on download or send. |

## Shared workspace permissions

The [overview](../src/lib/workspace-overview.ts) applies each grant separately. The organisation owner has access to every overview metric. Disallowed metrics are omitted. A visible zero means there are no matching records.

| Data | Additional authorised members |
| --- | --- |
| Property count and eight most recently linked property titles | Managers with `manage_property_operations`, `view_operational_reports` or `view_property_performance`. Owner representatives with `view_owned_properties` or `view_property_details`. |
| Open maintenance count | Managers and maintenance staff with `view_maintenance`. |
| Signed rental agreement count | Managers with `view_leases`. |
| Transaction count | Managers with `view_payments` and accountants within the ledger scope described above. |

The [membership rules](../src/lib/domains/management.ts) require active status and exclude removed, revoked and expired invitations. Directly provisioned active seats can retain the legacy pending invitation default. An accepted invitation's original expiry date does not end membership. Selected assignments always use their listing snapshot. Current assignments include later listings only when the invitation explicitly allows that. Future scope covers the organisation. The existing accountant policy treats a current empty snapshot as organisation-wide ledger access. Only the owner can assign that role in team administration.

## Release boundaries

The two public pages reuse existing listing interactions. They introduce no new payment, escrow, tenancy, document or workspace mutation endpoint. Keep Finance, Legal, Services and AI inside authenticated flows.

Before expanding financial workflows, reconcile the two legacy escrow release handlers, payout destinations, partial amounts, retry behaviour and provider confirmation. Each new workspace action needs an operation-specific check of the actor, organisation and target resource. The session preference alone grants no access.

## Regression coverage

Run these from the repository root with the generated Prisma client.

```sh
npm test -- tests/lib/portal-registry.test.ts tests/components/discovery-portals.test.tsx tests/api/role-boundaries.test.ts tests/api/clerk-role-provisioning.test.ts tests/components/pricing-redirects.test.ts
npm test -- tests/lib/portal-context.test.ts tests/api/listing-portal-links.test.ts tests/lib/mortgage.test.ts tests/api/application-scope.test.ts
npm test -- tests/lib/workspace-overview.test.ts tests/components/workspace-switcher.test.tsx tests/api/workspace-membership.test.ts tests/api/estate-account-settings.test.ts tests/api/estate-manager-invitations.test.ts
npm test -- tests/api/workspace-ledger.test.ts tests/api/application-scope.test.ts tests/lib/building-permissions.test.ts tests/lib/facility-org-access.test.ts tests/api/org-maintenance-access.test.ts
npm test -- tests/api/portal-payment-binding.test.ts tests/lib/confirm-paystack-payment.test.ts tests/api/tenant-payment-verification.test.ts
npm test -- tests/lib/domain-scope.test.ts tests/api/listings.test.ts tests/api/saved-listings.test.ts tests/api/shortlet-booking.test.ts tests/lib/shortlet-availability.test.ts tests/estate-finance.test.ts
```

The tests use local mocks and signed test payloads. Staging still needs separate checks with two organisations, a removed member, a cross-organisation listing, concurrent callbacks and a disposable payment account.
