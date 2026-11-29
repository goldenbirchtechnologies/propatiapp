# Agent dashboard redesign audit

Date: 2026-11-29

Scope: `src/app/dashboard/agent`, agent API routes, shared navigation/auth, and the Prisma models that back assignments, listings, agreements, applications, bookings, transactions, wallets, and verification.

## Executive summary

The repository already contains a broad agent workspace: 30+ route files, server-rendered data loading on the major pages, invitation/assignment tables, listing access queries, and role-aware API helpers. The brief is therefore an alignment and hardening project, not a greenfield build.

The highest-risk mismatch is that the current UI still presents the agent as a general property manager in places, while the brief requires a delegated marketing and CRM workspace. The existing schema also treats `Listing` as both the landlord-owned asset and the public advertisement. The safest first stage is to keep that compatible model, make assignment access authoritative, and add a separate marketing-listing model only when the current listing workflow cannot express the required approval/media lifecycle.

## Health score

| Dimension | Score | Finding |
| --- | ---: | --- |
| Accessibility | 2/4 | Shared primitives exist, but dense agent tables contain small controls, several icon-only actions, and inconsistent semantic states. |
| Performance | 2/4 | Server data loading is good, but several pages fetch large unpaginated collections and some clients render static pagination controls. |
| Theming | 3/4 | Light/dark tokens and shared agent tokens exist, but agent clients still scatter zinc/emerald literals and hard-coded dark colors. |
| Responsive design | 2/4 | Responsive grids exist, but wide tables, minimum widths, and dense toolbars need mobile row/card variants. |
| Anti-patterns | 1/4 | The surface has repeated “sync/sovereign/MLS” copy, fake-looking operational telemetry, duplicate navigation concepts, and some hardcoded states. |
| **Total** | **10/20** | **Acceptable — significant work needed** |

## Verified findings

### P1 — Agent IA does not match the approved workflow

Location: `src/lib/navigation.tsx:219`

The sidebar was grouped around “Property Management”, “Finance”, “Operations”, and “Invitations”, while the brief calls for Assigned Properties, Marketing, Leads & CRM, Property Operations, Finance, and Account. Several important routes were either absent from the sidebar or presented under misleading labels. The navigation has now been reorganized around the brief while keeping existing working routes available.

### P1 — Properties API used a weaker auth path

Location: `src/app/api/dashboard/agent/properties/route.ts`

The route used `getCurrentUser()` and a manual role check instead of the shared `withAuth(request, ['agent'])` boundary. That made it inconsistent with the rest of the agent API surface and harder to extend with active-account and structured authorization behavior. It now uses the shared guard.

### P1 — Assignment permissions were not enforced by the shared helper

Location: `src/lib/api-auth.ts:130`

`requireAgentPermission` accepted a permission argument but only checked whether the agent could see the listing. This allowed a caller that reached an assigned listing to pass a mutation guard without holding the requested permission. The helper now requires an active assignment and checks permission aliases used by the brief (`edit_marketing_content`, `publish_listing`, and `view_property_documents` included).

### P1 — Assignment model is missing lifecycle and unit-scope fields

Location: `prisma/schema.prisma:2596`

`AgentAssignment` has permissions, scope, status, and timestamps, but no effective/expiry dates, revocation actor/timestamp, commission snapshot, or selected-unit IDs. `AgentInvite` stores listing IDs as JSON. This is enough for the current property-level flow but not enough to satisfy expiry, selected-unit isolation, or historical commission requirements. This needs a migration in the next stage.

### P1 — Legacy `listing.agentId` access can bypass assignment lifecycle

Locations: `src/app/dashboard/agent/page.tsx`, `src/app/dashboard/agent/properties/page.tsx`, `src/app/api/dashboard/agent/properties/route.ts`

Several queries use `agentId = user.id OR active assignment`. Because `agentId` is mutable legacy data, it can keep access alive after an assignment is revoked unless every mutation and read path treats it as a strictly temporary compatibility path. The acceptance route also writes `listing.agentId` when accepting an invite. This needs a migration plan and an explicit compatibility flag.

### P1 — Several agent pages use an indirect role redirect

Locations: `src/app/dashboard/agent/*/page.tsx`

Many pages use `redirect('/dashboard')` for unauthenticated or wrong-role users. The root route currently resolves the role, so this is not a broken URL, but it adds an unnecessary hop and bypasses the documented single-source-of-truth helper. Agent pages should redirect directly with `getRoleRedirectPath(user.role)` after authentication, and unauthenticated requests should go to `/sign-in`.

### P2 — Hardcoded or misleading “real” states remain

Locations: `src/app/dashboard/agent/AgentDashboardClient.tsx`, `src/app/dashboard/agent/profile/page.tsx`, `src/app/dashboard/agent/reputation/page.tsx`, `src/app/dashboard/agent/verifications/*`, and `src/app/dashboard/agent/PROMPTS.txt`

Examples include “Prisma Sync”, “Lands Bureau Sync”, “SSL ENCRYPTED (EAL6+)”, a fabricated profile approval fallback, an empty review prop used with score UI, hardcoded verification progress, and placeholder submission history. These should become database-derived states or explicit unavailable states.

### P2 — Dashboard KPI contract does not match the brief

Location: `src/app/dashboard/agent/page.tsx`

The dashboard counts agreements and conversations, but does not yet expose active marketplace listings, current-period leads, upcoming customer viewings, or real performance series. It also labels pending commission as “Pending Secure Payment”, which is not the same financial state.

### P2 — “Create listing” is linked but has no route

Locations: `src/app/dashboard/agent/listings/AgentListingsClient.tsx` and dashboard quick actions

The UI links to `/dashboard/agent/listings/new`, but no page exists. This is a dead action and should be implemented only after the assignment/permission contract is finalized.

### P2 — Wide tables and static pagination dominate the workspace

Locations: listings, deals, clients, applications, commissions, and pipeline clients

Most pages render desktop-oriented tables with a fixed-looking toolbar and pagination controls that are not backed by query params. On mobile, this increases horizontal scrolling and makes the main actions hard to reach.

### P3 — Naming and tone are inconsistent

Examples include “Managed Properties”, “Assigned Property Listings”, “Sovereign Portal”, “Lands Bureau Sync”, and “Physical Site Inspection” used as dashboard calendar content. The brief calls for a practical delegated-operations workspace with clear property-specific next actions.

## Data model assessment

Good foundations: `AgentInvite`, `AgentAssignment`, owner-linked `Listing`, unit-level occupancy, `Agreement.agentId`, transaction commission fields, wallet records, verification records, and audit-log infrastructure all exist.

Missing or insufficient for the brief: explicit assignment expiry/revocation metadata, selected-unit scope, assignment commission terms snapshot, a distinct marketing-listing approval/publication lifecycle, first-class leads and viewing events, and historical commission calculation inputs.

## Next implementation stages

1. Replace remaining `/dashboard` redirects with `getRoleRedirectPath` and add route-level loading/error states.
2. Add assignment lifecycle fields and a reusable authorization query that checks agent, active dates, selected units, and permission. **Started:** lifecycle fields, migration, active-window checks, and permission enforcement are now implemented.
3. Implement `/dashboard/agent/listings/new` as a real assigned-property/unit wizard with server validation. **Started:** the page and `/api/dashboard/agent/marketing-listings` now create owner-linked marketing records without duplicating the source property.
4. Add first-class lead and viewing records, then connect dashboard KPIs to them. **Started:** `AgentLead`, `AgentViewing`, scoped APIs, lead workspace, viewing scheduling, and dashboard counts are now implemented.
5. Remove fabricated telemetry and hardcoded verification/reputation states. **Started:** license overview/history now read and write real records; misleading listings telemetry has been removed.
6. Add query-param pagination and mobile card views to the largest tables.

## Current remaining work

- The owner approval workflow is implemented in Landlord → Agent Management, including rejection reasons and published/rejected state transitions.
- Public marketplace browsing still reads the canonical `Listing` feed. A final adapter is needed if approved `MarketingListing` records must appear as distinct agent-authored adverts rather than remaining linked marketing records.
- The largest legacy tables still need mobile card variants and query-param pagination.
- Property Documents, Turnover Tasks, and Listing Analytics now have dedicated agent routes with assignment-scoped data and empty/loading states.
- Turnover task API access now checks active assignment windows and `manage_turnover_tasks` permission for agent reads and writes.
- Public listing responses now overlay an approved marketing record's public copy while retaining the landlord-owned source listing and attribution.
- Invitation review now supports explicit decline and displays assignment expiry context before acceptance.

## Completion pass — 2026-11-29

- Added assignment lifecycle fields, unit scope, commission terms, active-window authorization, and owner-controlled marketing approval/publication.
- Added agent pages for analytics, documents, leads, search, turnover, and listing creation; connected navigation and empty/loading states.
- Added scoped APIs for marketing listings, leads, viewings, documents, turnover, search, invite decline, landlord approval, and public marketing overlays.
- Hardened application recommendations, agreement creation, maintenance, finance reads, schedule reads, and lead/viewing reads against expired or revoked assignments.
- Removed fabricated dashboard/listing/verification telemetry and replaced dead listing actions with truthful scoped actions or real links.
- Validation: `npx prisma validate`, `npx prisma generate`, targeted ESLint, and `npx next build` pass. The build reports existing non-blocking export-conflict and mock-service warnings.
- Database migration application remains an infrastructure step: the repository's historical shadow migration `20261123133000_add_property_space_registry` fails because it references a missing `country_id` column. The new migration is present but was not applied automatically.

