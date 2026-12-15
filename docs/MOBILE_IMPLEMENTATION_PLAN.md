# PropatiBox mobile implementation plan

**Android and iOS · React Native, Expo and TypeScript · 15 December 2026**

**Status** — Proposed engineering plan based on a read-only inspection of the local checkout. No mobile build, provider configuration, database migration or device test has been performed.

## 1. Release decision

Build **one Expo app for Android and iPhone** in this repository. Keep the existing Next.js site, API handlers, Clerk instance per environment, Supabase database and provider integrations. Use native screens for everyday tasks. Open a system browser for hosted payment and identity checks where required. A tenant should be able to save a Lagos apartment on the web, apply on Android, then check an invoice and receipt on iPhone using the same account.

The proposed first public release serves **visitors and tenants in Nigeria**. It delivers a complete renter journey while the other roles continue to operate on the web. The follow-up releases below extend the same app to landlords, agents and estate managers. Keep admin on the web unless a separate staff use case is approved. These are planning assumptions, open to reprioritisation.

| Milestone | What users can do | Exit decision |
| --- | --- | --- |
| M0 · Feasibility | On both phones, browse a real staging listing, authenticate, satisfy tenant MFA, save it and see it on web. Prove Dojah and Paystack round trips with provider test modes. | Establish that identity, session continuity and payment return work before building the remaining screens. |
| M1 · Private beta | Search, save, onboard, request inspections, apply, message, report or block, check alerts and manage account settings. | Invite a controlled cohort after moderation, deletion and data isolation tests pass. |
| M2 · First store release | Add tenant overview, agreements for reading, invoices, eligible NGN checkout, receipts, support, push and recovery from interrupted flows. | Release both platforms after the gates in sections 9–10 and the final checklist. |
| M3 · Landlord and agent | Bring portfolio, listings, enquiries, viewings and assigned work to mobile. | Release each role independently after cross-account tests. |
| M4 · Estate operations | Manage organisational context, units, tenants, maintenance and service charges. | Verify membership scope and revocation across organisations. |
| M5 · Extended workflows | Prioritise signing, stamp duty, short lets, wallet, payouts, subscription purchases and offline documents separately. | Each workflow needs its own product, provider, privacy and reconciliation acceptance tests. |

## 2. Effort, ownership and delivery sequence

These are **engineering effort estimates in person-weeks** for both platforms combined. They assume an operational staging environment, reuse of the web business rules, one experienced React Native engineer, one backend engineer and part-time design, QA and release support. Test on both platforms throughout. The estimates include feature tests and scheduled hardening. They exclude store queues, account verification, legal review, translations awaiting reviewers and major provider or web repairs.

| Work item | Mobile | API / backend | Depends on | Evidence of completion |
| --- | ---: | ---: | --- | --- |
| A. Baseline, workspaces, development clients and CI | 1 | 0.5 | Access to staging and signing | Both binaries install. Existing web build and tests retain their baseline. |
| B. Session, MFA and cross-platform proof, including provider spikes | 1.5 | 2 | A | M0 recording, redacted response fixtures and issue list |
| C. Navigation, design primitives, localisation, search and saved listings | 2 | 1 | A, authenticated actions after B | Search and save survive device change and network retry. |
| D. Onboarding, Dojah, profile, inspections and applications | 2 | 1.5 | B, C | A new tenant can apply. A blocked tenant gets the correct next step. |
| E. Messaging, moderation, notification inbox, settings and deletion | 2 | 2 | B, C | M1 usability test and end-to-end moderation and deletion evidence |
| F. Overview, agreements, checkout, reconciliation, receipts and support | 2 | 1.5 | B, D | Confirmed test payment produces one receipt across channels. |
| G. Push delivery, universal links and app links | 1 | 1 | A, E, F for payment targets | Permission and multi-device tests pass. |
| H. Device matrix, regressions, store assets, beta fixes and rollout drills | 2 | 1 | C–G | M2 release records and rollback exercise |
| **Total** | **13.5** | **10.5** | | **24 person-weeks before contingency** |

Allow **16–20 calendar weeks** to reach M2 submission with the two engineers above, or roughly **28–34 weeks** with one engineer covering both disciplines. This revises the earlier broad estimate to include custom MFA, identity handoff, deletion, moderation and payment recovery. Re-estimate after B using measured build times and unresolved provider issues. Budget using each role's weekly rate times the effort above, plus QA/design, devices, build usage and contingency. No labour rates are assumed.

- **Weeks 1–3.** A and B. Start store enrolment, domain access, staging setup and provider test access immediately. Record decisions about store accounts and first-release markets.
- **Weeks 4–8.** C and D. Backend prepares moderation, deletion and notification records while mobile builds the marketplace and onboarding.
- **Weeks 9–11.** E and first internal beta. Begin F using verified fixtures. Rehearse store review sign-in.
- **Weeks 12–15.** Finish F and G. Distribute signed release candidates. Start or continue any required closed test early enough for the final release.
- **Weeks 16–20.** H, defect margin and submission. Production timing depends on each store. Avoid tying both launches to the same date.

**Accountability.** Mobile owns native UX, device state and build profiles. Backend owns data access, permissions, provider callbacks and migrations. QA owns the device matrix and reconciliation evidence. Product owns scope, translations, consent, support procedures and submitted store claims. The release owner holds signing access, stages deployment and can disable an affected feature.

## 3. Repository findings and reuse boundaries

The working tree contained 361 `page.tsx` files and 421 API `route.ts` files at inspection. A text search found 119 pages containing `prisma.`. Counts are a sizing signal only. Use route contracts and tested journeys to measure coverage. The checkout includes changes to the web app and localisation, so record the starting commit and outstanding changes before implementation.

| What exists | Decision for mobile |
| --- | --- |
| [package.json](../package.json) declares Next.js `^15.5.19` and React `^18.3.1`. Older project notes mention Next 14. [CI](../.github/workflows/ci.yml) uses Node 20.x. | Validate the locked web versions first. Keep React Native on Expo's supported React pair. Avoid a web framework upgrade as a side effect. |
| [Root TypeScript config](../tsconfig.json) includes all TS/TSX and maps Prisma to a local declaration. [Next config](../next.config.js) allows build-time type and lint failures. | Exclude `mobile/**` and its generated files from the web compiler. Give mobile its own TS config and explicit checks. Keep a separate web type check. |
| [Auth](../src/lib/auth.ts), [API guards](../src/lib/api-auth.ts), [middleware](../src/middleware.ts) and [MFA proof](../src/lib/mfa/session.ts) | Keep identity, active/ban checks, authorisation, role paths and MFA on the server. Verify native bearer requests in staging. |
| [Tenant overview](../src/app/dashboard/tenant/overview.ts) and [saved page](../src/app/dashboard/tenant/saved/page.tsx) query server data. | Extract reusable server functions and expose narrow JSON views. Keep the web pages as consumers. |
| [Prisma schema](../prisma/schema.prisma), provider clients, PDF generation, webhooks and scheduled reconciliation | Remain server-only. Reuse the database and secrets. No direct mobile Prisma or Supabase database access. |
| [Language configuration](../src/i18n/config.ts), [catalog](../src/i18n/catalog.ts), [messages](../messages) and [navigation](../src/lib/navigation.tsx) | Share portable translations, labels, colours and feature vocabulary. Rebuild navigation, forms, maps, charts and signatures using native components. |
| [Browser push](../src/app/api/push/subscribe/route.ts) stores a web subscription on the user. | Keep web push working. Add a separate collection of native device registrations and delivery receipts. |

### Target structure

```text
repository/
  package.json, package-lock.json     npm workspaces, existing web scripts
  src/app/                            Next.js pages and API handlers
  src/app/api/mobile/v1/              new protected mobile views and operations
  src/lib/                            shared server use cases, policy and integrations
  prisma/                             additive migrations and schema
  packages/contracts/                 runtime schemas, DTOs, API errors and fixtures
  packages/shared/                    pure formatting, locale keys and brand tokens
  mobile/
    app.config.ts, eas.json           build variants, app identity, native plugins
    src/app/                          Expo Router routes and layouts only
    src/features/                     marketplace, onboarding, tenancy, inbox, account
    src/components/                   native controls and screen states
    src/lib/                          transport, session, query cache, links and telemetry
    assets/                           app icon, splash, fonts and licensed assets
    tests/                            component and integration tests
    e2e/                              Android and iOS journeys
  .github/workflows/                  web checks and separate mobile checks
```

**Dependency rule.** Both applications can import the two shared packages. Neither shared package may depend on React, Next.js, Prisma, Clerk server APIs, environment secrets, DOM globals or Node-only modules. Extract individual pure schemas from `src/lib/validators.ts` as needed. Never import the entire web utility tree into Metro. Keep deep-link and feature names separate from role-to-dashboard mapping.

## 4. Work item A — bootstrap without disrupting the web app

1. Capture the existing web install, test, type, lint and build results in a clean checkout. Preserve all local web work. Record existing failures separately. Use `npm run build`, which already runs `prisma generate && next build`. Do not point tests at production.
2. Use npm workspaces for `mobile` and `packages/*`. Keep the Next app at the root, a single root lockfile and explicit workspace dependencies. Scaffold with the [Expo TypeScript Router template](https://docs.expo.dev/get-started/create-a-project/). Use the [Expo monorepo configuration](https://docs.expo.dev/guides/monorepos/) and standard `expo/metro-config`. Inspect npm hoisting, React resolution per app and native autolinking. One React instance per running app is essential. Check that the web production output does not include mobile modules.
3. Candidate baseline from the [Expo compatibility matrix](https://docs.expo.dev/versions/latest/) is SDK 58, React Native 0.88 and React 19.3, with Node 22.13+ in a supported LTS line. Verify the stable template, Clerk and Expo module compatibility at kickoff, pin the tested versions and lock CI and EAS to that Node line. Check web compatibility with the selected install environment before switching CI. Do not force the root React 18 into mobile or force peer dependencies through install errors.
4. Configure Expo Router, development clients and Continuous Native Generation. Express native changes through app configuration and config plugins. Add `@clerk/expo`, SecureStore, TanStack Query, Zod, React Hook Form, Expo Image, Linking, WebBrowser, Notifications and localisation as their features land. Prefer `npx expo install` for Expo and native dependencies. Use native styles and accessible controls. Keep image/document picking, sharing, file access and biometric libraries behind the features using them.
5. Use a company-controlled Expo organisation, Apple team and Google Play account. Confirm control of the production HTTPS domain and availability of permanent identifiers before registration. Example only — `ng.propatibox.mobile` with `.dev` and `.preview` variants. Configure matching Clerk redirects, link associations, Firebase applications and push credentials for each environment. Use [EAS project configuration in the mobile directory](https://docs.expo.dev/build-reference/build-with-monorepos/).
6. Create a root [`.easignore`](https://docs.expo.dev/build-reference/easignore/) carrying forward the Git exclusions. Exclude local environment files, signing material, logs, build caches, database dumps, QA captures and unrelated server files. Keep the root lockfile, required workspace manifests, shared source and selected translations. Inspect the actual build archive before the first cloud upload and verify a clean install from it.
7. Set public mobile configuration only for API origin, Clerk publishable key, app variant and public identifiers. Every `EXPO_PUBLIC_*` value is readable in the app. Keep database URLs, provider secrets, webhook keys, service credentials and signing keys outside app bundles and Git. Require HTTPS outside local development. Reject release builds with localhost, bypass auth, staging keys or mock provider settings. On a physical phone use reachable staging HTTPS.

| EAS profile | Data and build | Distribution |
| --- | --- | --- |
| development | Separate dev services, development client, debug tools | Android APK and registered iPhone devices |
| preview | Staging services and real sandbox callbacks, release-like settings | Internal APK and ad hoc iOS for registered devices |
| production | Store identity, live configuration, no test switches | Android AAB to Play testing and iOS to TestFlight, then promote the tested binaries |

Use real development builds for integration work. From Windows use Android Studio locally and EAS macOS workers for iOS. Use an actual iPhone for camera, sign-in, link return and notification testing. Arrange Mac access if a native Xcode debugging session becomes necessary.

### Suggested execution order for the first pull requests

- [ ] **PR 1** — Baseline report, workspace boundaries, mobile scaffold, web exclusions, lockfile review and CI matrix. No changes to runtime web behaviour.
- [ ] **PR 2** — Public listing schema and redacted fixture, API client, Explore → Detail on both devices. Record a budget-device trace.
- [ ] **PR 3** — Clerk staging login, native MFA proof, redacted bootstrap and sign-out. Pair server policy tests with device tests.
- [ ] **PR 4** — Saved-list read/write endpoints, cross-device save and duplicate-request tests.
- [ ] **PR 5** — Verified links and sandbox Dojah and Paystack round trips. Publish a feasibility report and revised M1/M2 estimates.

## 5. Work item B — sign-in, security and API contracts

### Session flow

1. Enable the [Clerk Native API](https://clerk.com/docs/expo/getting-started/quickstart) in staging and review sign-up abuse controls. Configure `ClerkProvider` with the supported SecureStore token cache. Start with an enabled email sign-in and recovery method. Add social providers only after checking each provider's return path and Apple's login rules. Register exact callback URLs per variant.
2. For protected requests obtain a current Clerk session token and send it as an [Authorization bearer token](https://clerk.com/docs/guides/development/making-requests) to the configured API origin only. Prove it reaches `clerkMiddleware → resolveAuthUserId → withAuth` with the correct Clerk user and session IDs. Test without any browser cookie and with the dev bypass off. Require JSON failures for API requests, including middleware errors.
3. Use `GET /api/auth/me` for the initial proof. It returns `{ user }` while other routes use `{ success, data }`. After sign-up, handle a delayed Clerk webhook with bounded retry and a server-side provisioning check. Review [both](../src/app/api/auth/clerk-webhook/route.ts) [handlers](../src/app/api/webhook/clerk/route.ts), identify the configured endpoint and consolidate idempotent processing. Their deletion lookups differ between `id` and `clerkId`. Test with distinct IDs, delayed events and duplicates.
4. Build `GET /api/mobile/v1/session` after MFA for a single bootstrap response containing safe profile fields, preferred language, onboarding summary, allowed features, supported app version and `dashboardPath` from `getRoleRedirectPath()`. Privileged features require explicit allowed roles on the server plus resource, assignment or membership checks. Treat navigation visibility as presentation only. Use the server-supplied path for web continuation. No second role-to-path table. For an unsupported role present a web continuation and sign-out without changing the account.
5. In M2 allow tenant registration only through the approved creation process. Review [onboarding role mutation](../src/app/api/onboarding/role/route.ts) before native sign-up. It currently accepts a role update. Avoid calling it to switch existing identities. Enforce the repository creation/admin policy across channels, preserve legitimate existing onboarding through regression tests and never grant roles from client metadata.
6. On foregrounding, renewal or account change, refresh session and permissions. Cancel outstanding requests and clear user-scoped data, temporary documents, pending return intents and MFA proof at sign-out. Revoke the device association and Clerk session. An offline logout must immediately remove local access and handle interrupted revocation on reconnect. Keep notification previews generic.

### Tenant MFA is a release dependency

The existing middleware checks `propati_mfa_session` and `propati_trusted_device` cookies. A valid Clerk token alone may receive `401 MFA_REQUIRED` or `403 MFA_SETUP_REQUIRED`. Never send these users through an endless login refresh.

- First test whether native networking reliably preserves the existing secure cookie across app restarts, foregrounding and token renewal on both OSes. Keep the browser path intact. If the cookie path is unreliable, use the following explicit native proof contract.
- Reuse [setup](../src/app/api/users/mfa/setup/route.ts), [verification](../src/app/api/users/mfa/verify/route.ts) and [challenge](../src/app/api/users/mfa/challenge/route.ts) logic. Only after a successful server challenge for a validated bearer session issue a short-lived signed proof tied to that Clerk user and session. Keep it in SecureStore and present it in a dedicated header on first-party protected requests. Validate it in middleware using the existing signing and expiry rules. Reject mismatched, expired or revoked sessions. Redact the header everywhere. No native remembered-device feature in M2.
- Limit pre-MFA access to the exact status, enrolment and challenge operations needed. Test TOTP setup using a manual key on the same phone, recovery code handling, lockout and recovery. Review the SMS challenge send operation separately since `/api/users/mfa/sms-backup` is outside the current middleware exceptions. If enabled, expose only authenticated, rate-limited challenge delivery for the existing verified number.
- Audit `/api/listings(.*)` in the public matcher. Public listing reads and protected actions under this prefix need different checks. Apply the same policy to writes and private reads on web and mobile. Preserve public browsing. Avoid broad exceptions for `/api/mobile`.
- Optional Face ID or fingerprint unlock is a later local convenience. It cannot satisfy server MFA, authorise payment or change a role.

### Contract rules

Prefer existing endpoints when their policy and payload fit. Add small, versioned views for missing operations and sensitive projections. Call shared server functions directly from handlers. Avoid a second set of business rules or internal HTTP loops. Each feature PR ships its schema, redacted examples, API tests and mobile parser together.

| Contract concern | Implementation |
| --- | --- |
| New JSON responses | Success carries `data` and optional `pageInfo`. Failure carries `error.code`, a safe message, optional field errors, `retryable` and a request ID. Keep existing response shapes compatible via endpoint-specific parsers. Handle binary PDFs separately. |
| Money | For new DTOs use `{ "currency": "NGN", "amountMinor": "12500000" }` for ₦125,000.00. Document units for each existing route. Listing and invoice amounts can be major units while transactions use kobo. Convert once on the server. Never infer units by magnitude. |
| Time and paging | Use UTC ISO timestamps for instants, Nigeria-local calendar dates for inspections, and explicit price periods. Respect each existing page/limit or cursor contract. Key caches by environment, user, organisation, locale and filters. |
| Reliability | Refresh a genuinely expired Clerk token once. Distinguish 403 role denial, 404 unavailable, 409 conflict/pending, 422 validation, 429 limits and 503 dependency failure. Retry safe reads with bounded backoff. For writes require a stable operation ID or reconcile server state before retry. |
| Security | Derive identity from the verified session. Validate all input, shape responses with allowlists and send private data with `no-store`. Do not forward auth headers on redirects to providers. Exclude tokens, chat, identity data, bank details and PDF contents from logs and analytics. |
| Compatibility | Add fields before removing old ones. Test current and previous supported clients against staging. Ship the compatible API first, then clients. Retire fields only after adoption and an announced support window. |

## 6. Work items C–F — screen and endpoint backlog

All paths in the middle column are **existing** routes relative to `/api`. Proposed `/mobile/v1` paths in the last column also live under `/api`. Check schemas and permissions before adoption. Reuse of a route does not establish its readiness for a native client.

| Experience | Existing starting point | Required work and acceptance |
| --- | --- | --- |
| Explore, filters, property details, gallery and share | GET `/listings`, `/listings/[id]`, `/public/listings` | Use the paged search for filters. The public feed only takes a limit. Project the same published marketing data, verified state, currency, period and representative as web. No raw owner email, private documents or unrestricted verification objects. Use a narrow public response if needed. A removed listing shows unavailable. |
| Saved properties | POST and DELETE `/listings/[id]/save`, tenant saved server page | Add GET `/mobile/v1/saved` and PUT/DELETE `/mobile/v1/saved/[id]`. Use unique user/listing upsert and repeat-safe deletion. The current POST toggles, so a replay can undo a save. Test double taps, lost acknowledgement, hidden listing and changes on web. |
| Account, profile and language | GET/PATCH `/users/me/profile`, `/users/me/tenant-profile` | Whitelist the fields needed by each form. Persist preferred language on the profile. Dossier updates take `{ section, data }`. Show validation by field. Roles and verification flags are read-only. |
| Tenant onboarding | GET `/onboarding/status`, POST `/onboarding/location`, `/onboarding/contact`, `/onboarding/phone/verify`, `/onboarding/phone/resend`, `/onboarding/employment`, `/onboarding/guarantor`, `/onboarding/skip`, `/onboarding/complete` | Render steps from the server snapshot, including identity and tenant profile. Respect verified phone, skip rules, blocked state and completion checks. Refresh after each write. Kill and reopen halfway and verify the right step resumes. |
| Identity | POST `/verification/dojah/initiate`, GET `/verification/dojah/status`, POST `/verification/dojah/webhook` | Use the hosted handoff below. Return minimal status and safe next actions. `/onboarding/identity` is retired with HTTP 410. |
| Inspection and application | GET/POST `/inspection-bookings`, GET/POST `/applications`, GET/PATCH `/applications/[id]` | Query availability by listing and date. Submit a valid slot and type for eligible rent/sale listings, handle 409 and refresh. Add a scoped history read if the tenant overview lacks it. Respect blocked onboarding and application rules. A second tap creates no duplicate. |
| Tenant home | [loadTenantOverview](../src/app/dashboard/tenant/overview.ts), [loadTenantFinance](../src/lib/tenant-payments-server.ts) | Move page-local data logic to a server module used by both clients. Add GET `/mobile/v1/tenant/overview` for active lease, next payment, applications and recent activity. Distinguish unavailable, empty and zero. Never show a query failure as a settled balance. |
| Inbox and conversation | GET/POST `/conversations` and `/conversations/[id]/messages`, POST `/conversations/[id]/mark-read` | Scope via [conversation access](../src/lib/conversation-access.ts). Use the `before` cursor, foreground refresh, bounded active-thread polling and notification invalidation. Add a unique sender/thread/client message ID for retries. Preserve pending and failed states. Defer file messages until secure attachment handling passes. |
| Safety and support | POST `/listings/[id]/flag`, GET/POST `/support/tickets`, `/support/tickets/[ticketId]/messages` | Add message/user reporting and blocking, abuse queue, support contact and staff workflow. Exercise web-originated messages against a mobile block. |
| Notification centre | GET `/notifications` and `/notifications/unread-count`, PATCH `/notifications/[id]/read`, POST `/notifications/mark-all-read`, GET/PATCH `/users/notification-preferences` | Align settings with web, render known event types and fall back to the inbox. The inbox remains readable without OS notification permission. |
| Invoices and payment | GET `/invoices` and `/invoices/[id]`, POST `/invoices/[id]/pay`, GET `/payments/verify/[reference]` | Show eligible NGN invoices, status and breakdown. Add a server-side eligibility check for onboarding and permitted transaction categories. Prove cancellation, delayed verification, refunds, repeat taps and callback recovery. |
| Receipts and agreements | POST `/tenant/finance/receipts`, GET `/agreements`, `/agreements/[id]`, `/agreements/[id]/pdf` | Expose a safe paged tenant finance read if needed. Request PDF receipts by confirmed transaction IDs, view and share only on explicit action. The agreement endpoint can redirect. Prefer authorised streaming or short-lived signed delivery. Purge temporary files. Signing comes later. |
| Privacy and deletion | Account settings, Clerk webhook handlers and Prisma relations | Add an authenticated deletion request and status flow, plus a public web request page. See section 8 for completion criteria. |

### Native navigation and UX

Use Expo Router stacks inside **Explore · Saved · My tenancy · Inbox · Account**. Allow guests to search, share and open listing links. For protected actions remember only the intended destination and listing ID. Resume after authentication and required onboarding, then ask for confirmation before any consequential write. Place notifications in the header, payments under My tenancy and security, language, support and deletion under Account.

- Build shared screen headers, type and spacing tokens, listing cards, currency displays, filter sheets, date and slot pickers, document rows, status badges, accessible error summaries and loading, empty, offline and retry states.
- Respect iOS safe areas, swipe-back, Dynamic Type and VoiceOver. Support Android system back, keyboards, font scaling, TalkBack and notification channels. Keep unsaved form state when navigating back. Test a small phone and an inexpensive Android device before visual sign-off.
- Share approved English, Yorùbá, Hausa and Igbo message keys through a portable subset of `messages/*.json`. Use compatible ICU formatting. Resolve signed-in language from the profile and guest choice locally. Review payment, consent and verification translations with speakers before claiming support. Preserve accents and test long labels and currency formatting.
- Virtualise feeds, request appropriately sized Cloudinary variants, lazy-load galleries and cancel stale searches. Default to online writes and cached public browsing with a clear stale indicator. Keep personal queries in memory. Never queue checkout, KYC, agreement signing or deletion for automatic offline submission.

### Dojah proof and release path

The [current initiation handler](../src/app/api/verification/dojah/initiate/route.ts) creates a verification attempt and returns a reference, widget ID and `redirectUrl: null`. The [widget](../src/components/verification/DojahWidgetClient.tsx) runs in a browser. Opening the API response as a URL will fail.

1. Confirm the configured Dojah flow supports the proposed mobile browser experience in the sandbox. Add a minimal first-party HTTPS page hosting the existing widget. Issue a short-lived, single-use handoff bound to the signed-in user, attempt and allowed return path. Exchange it immediately, strip it from browser history and suppress referrers, third-party analytics and token logging. Never place Clerk tokens or identity details in URLs.
2. Limit the handoff to that attempt. Keep verification policy and widget selection on the server. Offer explicit consent, camera permission instructions, cancellation, retry and an expired-flow state. A browser may have a different signed-in user or no cookies.
3. Let the verified webhook update the matching attempt. Check expiry, superseded attempts, duplicates and ordering. Return to the app by verified link, then refresh a minimal status view and onboarding snapshot. A successful browser screen alone cannot approve identity.
4. If the browser flow cannot complete on either phone, evaluate the provider's supported native integration in a development build and re-estimate. Do not ship a bypass or simulated approval.

### Paystack proof and release path

1. Reuse the [invoice checkout handler](../src/app/api/invoices/%5Bid%5D/pay/route.ts) with its tenant, invoice ownership, row lock, amount calculation and pending-reference reuse. Resolve the correct eligibility policy before initialisation. Never let the app supply the payable amount, recipient or arbitrary callback.
2. Validate the checkout HTTPS host. Open the system browser. The existing return path is `/dashboard/tenant/payments/callback`. Preserve the web callback. For native checkout use a server-selected verified return link with a safe browser fallback. Keep the reference in account-scoped secure storage until resolved. Test a reused checkout that was originally started on the web.
3. On link receipt, app resume or manual refresh call the authenticated verification route. Use [verifyStoredPayment](../src/lib/verify-payment.ts), [confirmation](../src/lib/confirm-paystack-payment.ts), [webhook](../src/app/api/webhook/paystack/route.ts) and [cron reconciliation](../src/app/api/cron/paystack-reconcile/route.ts). Verify provider signature configuration, reference, currency and amount. Repeated callbacks and out-of-order events must settle once. Follow [Paystack verification](https://paystack.com/docs/payments/verify-payments/) and [webhooks](https://paystack.com/docs/payments/webhooks/).
4. Map pending `409` plus `retryable` to a processing state with bounded polling and a check-later option. Treat failed, mismatched and refunded transactions separately. Only confirmed server state unlocks the receipt. Invalidate the overview, invoice, history and receipt queries. Test a lost phone connection after debit with delayed webhook delivery.

## 7. Work item G — notifications and links

**Native push.** Use [Expo Notifications with FCM v1 and APNs](https://docs.expo.dev/push-notifications/push-notifications-setup/). Ask in context after a user saves a listing or starts a conversation. Handle declined permission, Android channels and token rotation. Register the Expo project ID and keep development, preview and production deliveries isolated.

1. Add authenticated PUT/DELETE `/api/mobile/v1/devices/[installationId]`. Derive the owner from auth and use a random installation identifier. Reconcile registrations at sign-in, token change, logout, account switch and deletion. Support multiple phones per user. Ensure a token cannot deliver the prior user's alerts after a switch.
2. Use the existing `Notification` row as the inbox record. Inspect [notification service](../src/lib/notification-service.ts) and direct Prisma inserts such as inspection bookings. Build a durable dispatch job for eligible events, including producers that bypass the service. Exclude historical rows at cutover, check preferences and deduplicate per notification and device.
3. Store delivery tickets, check [Expo push receipts](https://docs.expo.dev/push-notifications/sending-notifications/), retire `DeviceNotRegistered` tokens, back off transient failures and alert on persistent credential errors. Push is best-effort. Re-fetch the authorised inbox whenever the app resumes.
4. Start with messages, inspection changes, application updates and invoices. Use generic lock-screen text and opaque identifiers. Do not expose identity decisions, message contents, property addresses or financial amounts.

**Verified links.** Configure [Android App Links and iOS Universal Links](https://docs.expo.dev/linking/overview/) for selected paths only. Serve `/.well-known/assetlinks.json` with Play App Signing certificate fingerprints and `/.well-known/apple-app-site-association` with Apple application identifiers and paths. Verify HTTPS responses without auth, redirects or HTML, including the extensionless Apple file. Keep web fallbacks for users without the app.

| Incoming intent | Action on device |
| --- | --- |
| `/listings/[id]` | Open public detail and handle expired or unpublished listings. |
| Message, inspection or invoice notification | Resolve a known event type and resource ID. Authenticate, check MFA and fetch authorised content again. |
| Proposed `/mobile/return/payment` and `/mobile/return/identity` | Restore the matching pending flow, then query the server. Ignore unsolicited, mismatched or duplicate returns. |
| Unknown destination, revoked access or unsupported role | Show a safe screen or inbox. Never execute a URL from notification data or redirect to an arbitrary host. |

Test cold start, background, already open, signed out, switched account and browser-only paths. Explicitly test Android Play-signed and iOS TestFlight builds, because development identities differ.

## 8. Data changes, moderation and privacy

Start with the [current Prisma schema](../prisma/schema.prisma). The following are **proposed** changes. Reuse equivalent infrastructure if it exists by implementation time. Each migration needs forward compatibility with the deployed web build.

| Change | Minimum fields and invariants |
| --- | --- |
| `MobileInstallation` | Owner, installation ID, platform, environment, push token and hash, app build, locale, last seen and revoked timestamps. Unique active token per environment. Restrict access to raw tokens. |
| `NotificationDelivery` | Notification ID, installation ID, state, attempt count, next attempt, ticket ID, receipt status and timestamps. Unique notification/installation pair and index for pending work. |
| Message retry and critical actions | Optional client message ID with uniqueness by conversation and sender. Where existing constraints are insufficient, add scoped operation IDs and request hashes for retried creates. Reuse existing invoice references and saved-list uniqueness. |
| Identity handoff | Short-lived one-use hashed nonce, verification attempt, owner, expiry and consumption time. Atomically claim once. Expire abandoned records. |
| Reports and blocks | Reuse `ListingFlag` for listings. Add message/user reports with a review state, restricted evidence and audit trail. Enforce unique blocker/blocked pairs across clients. |
| Account deletion | Request ID, owner, verification time, state, processing timestamps and minimal audit evidence. Deduplicate open requests. Record the approved retention basis and deletion progress by system. |

Generate and review migration SQL in development. Rehearse on sanitised staging data using the configured direct database connection for migrations. Use the pooled connection for runtime queries. Apply reviewed additive migrations before deploying API readers or writers. Use `prisma migrate deploy` through the existing controlled release process. No production `db push`. Rehearse restore and disable new writes before any rollback. Leave additive fields in place while older clients remain active.

**User-generated content.** Before enabling chat, publish community rules, obtain required terms acceptance, filter abusive content, provide reporting and blocking, and route cases to staff with escalation and response ownership. Enforce blocks on the server across web, mobile and push. Keep essential tenancy notices available through an appropriate separate channel. Test with two users and a moderator. See [Apple review guidelines section 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content) and [Google Play UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en).

**Deletion.** Add Settings → Account → Delete account, recent authentication, consequences, confirmation, progress and support. Publish a working web request page accessible from the Play listing. Process deletion across Clerk, Prisma, Cloudinary, devices and downstream services. Reconcile pending payments and legal records under an approved retention schedule. Disclose retained categories and duration. Prevent re-provisioning by late webhooks. A disabled flag alone does not complete deletion. Follow [Apple account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [Google Play deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).

**Data handling.** Inventory every SDK and data flow including KYC, tenancy documents, contacts, analytics and payments. Obtain privacy review for Nigerian launch and any cross-border processing. For uploads, check types, content, size and ownership server-side. Request camera or picker access only when needed, support permission denial and clean temporary files. Keep public photos separate from restricted identity and legal documents. Avoid requesting contacts, background location or unrestricted gallery access for M2.

## 9. Work item H — testing and CI

### Automated checks

Keep web regression checks independent of the mobile job. The following commands are for implementation after scaffolding. Add the named mobile scripts to `mobile/package.json`. Pin tooling through the workspace lockfile. Configure CI caches with the lockfile, OS and Node version.

```powershell
# From the repository root in a clean CI checkout
npm ci
npx prisma generate
npm run lint
npx tsc --noEmit
npm run test
npm run i18n:check
npm run build

# Proposed mobile workspace checks
npm run typecheck --workspace mobile
npm run lint --workspace mobile
npm run test --workspace mobile
Set-Location mobile
npx expo install --check
npx expo-doctor
npx expo export --platform android --output-dir dist/android
npx expo export --platform ios --output-dir dist/ios
```

- **Contracts and backend.** Extend [MFA tests](../tests/lib/mfa-session.test.ts), [checkout](../tests/api/tenant-invoice-checkout.test.ts), [verification](../tests/api/tenant-payment-verification.test.ts), [payment confirmation](../tests/lib/confirm-paystack-payment.test.ts) and [conversation tests](../tests/api/conversation-details.test.ts). Add native bearer, role denial, ownership, callback replay, currency, locale and old-client fixtures. Test fresh and migrated schemas against a disposable database.
- **Mobile.** Use Jest with Expo support and React Native Testing Library. Cover form validation, focus, app resume, query invalidation, permissions, parser failures, MFA routing, duplicate events and logout. Run scripted end-to-end journeys with Maestro or an equivalent runner on Android and iOS. Include manual provider sandbox runs where automation cannot reproduce browser, camera or OTP behaviour.
- **Build checks.** Bundle both native targets on pull requests. Run actual signed builds on release candidates and after native dependency, config plugin or permission changes. A JS export is insufficient evidence of native compatibility. Inspect archives, source maps and logs for private data before distribution.

### Required release evidence

| Test | Expected result |
| --- | --- |
| Guest search on a budget Android device and small iPhone under throttled data | Useful content appears progressively. Pagination remains responsive. Offline and retry states are clear. |
| New tenant, existing tenant with MFA, blocked user, disabled account and web-only role | Correct destination or recovery with no privilege escalation, account duplication or MFA bypass |
| Save on web, remove on mobile, retry a timed-out save, change accounts | State converges after refresh. No previous user's data remains. |
| Identity cancellation, denied camera, expired link, delayed or duplicate signed event | Correct pending or final status and no false approval |
| Inspection collision, blocked application, accepted application and stale listing | Accurate server result, actionable feedback and no duplicate booking |
| Message retry, cursor boundary, report, block, two phones, sign-out and notification tap | One message, correct unread count, blocks enforced and no disclosure after account change |
| Provider decline, abandoned checkout, lost callback, duplicate event, amount mismatch and later refund | No false receipt, no double settlement and consistent invoice, ledger and history |
| PDF access for an unrelated tenant, revoked membership and interrupted download | Access denied or recoverable failure. No token leakage or orphaned private files. |
| Delete account from app and via web, then replay an earlier creation event | Data handling matches policy and deleted access stays revoked. |
| Upgrade previous build, rotate token, switch language, large text, screen reader and OS back gestures | No data loss or inaccessible critical action. Record exceptions by device and build. |

Include a low-memory Android phone, a recent Android phone, the oldest supported iPhone OS available to QA and a current iPhone. Test release mode over Wi-Fi, cellular, high latency, loss of connectivity and app termination. Use simulators for extra coverage. Document unsupported devices or OS versions explicitly.

**Proposed release thresholds.** No open critical or high-severity defects in covered journeys. All required monetary and access-control scenarios pass on both platforms. Target at least 99.5% crash-free sessions over at least 500 beta sessions, plus a p75 time to first useful listing under 3 seconds on the agreed mid-range Android/4G test profile. Report sample size and measured conditions. If data is sparse, extend the beta or document a release-owner decision. Never waive unresolved wrong-account access, incorrect charges or false identity approval.

## 10. Store preparation and release runbook

1. **Open accounts early.** Budget [Apple Developer Program membership](https://developer.apple.com/programs/enroll/) at US$99 per year and [Google Play registration](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) at US$25 once, subject to local pricing and eligibility. Confirm legal entity, account verification, domain ownership, delegated access and credential recovery. Check [EAS usage costs](https://expo.dev/pricing) against build frequency.
2. **Check the binaries.** Verify current [Apple SDK requirements](https://developer.apple.com/news/upcoming-requirements/) and [Play target API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) at release. The planning baseline is Xcode 26 or newer with the iOS 26 SDK or newer and Android target API 36 or higher. Match the Expo matrix for the actual build image. Confirm minimum supported devices separately.
3. **Classify purchases.** Restrict M2 checkout to explicitly reviewed real-world rent and eligible service invoices. Keep digital plan upgrades, paid listing boosts and in-app feature purchases out of M2, including links that solicit payment. Review each future SKU and market under [Apple section 3.1](https://developer.apple.com/app-store/review/guidelines/#payments) and [Google Play payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en). Separately review any wallet, escrow and payout features before enabling them.
4. **Prepare review materials.** Complete privacy policy, terms, support and deletion links, store privacy labels, Data safety, content ratings, permission reasons, SDK disclosures and any applicable financial declarations. Check Apple's login options rule if social authentication is enabled. Provide real screenshots from both platforms, accurate release scope and a reviewer account with synthetic data and an accessible MFA process. Never activate global auth bypass for review.
5. **Build from a recorded commit.** Configure unique version codes and build numbers, restricted upload keys and signing recovery. Run the commands below from `mobile/` with the configured EAS CLI. Build and submit are separate decisions. Select the precise reviewed build ID.

```powershell
npx eas-cli build --platform all --profile development
npx eas-cli build --platform all --profile preview
npx eas-cli build --platform all --profile production
$androidBuildId = Read-Host 'Reviewed Android build ID'
$iosBuildId = Read-Host 'Reviewed iOS build ID'
npx eas-cli submit --platform android --id $androidBuildId
npx eas-cli submit --platform ios --id $iosBuildId
```

6. **Distribute for review.** Use [Play internal testing](https://docs.expo.dev/submit/android/) and [TestFlight](https://docs.expo.dev/submit/ios/) first. For a new personal Play account created after 13 November 2023, plan for [at least 12 continuously opted-in closed testers for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) before applying for production access. Record the tester feedback and fixes. Complete store review separately from binary upload.
7. **Launch and monitor.** Use beta groups, a controlled first release and server feature flags. Where store rollout controls permit, expand exposure gradually. Monitor crashes, failed logins, onboarding completion, checkout pending age, webhook reconciliation, duplicate actions, support cases and delivery errors by OS and build. Assign coverage for the first 48 hours and review again on day seven.
8. **Recover safely.** Disable affected writes remotely while retaining status checks and receipt access. Pause rollout where available. Reconcile payments and communicate with affected users through the established support process. Ship a corrected signed binary for native changes. If adopting EAS Update, isolate channels and use a compatible [runtime version policy](https://docs.expo.dev/eas-update/runtime-versions/). Test rollback in preview. Reserve updates for compatible, store-compliant fixes. Keep the API compatible with already installed versions.

## 11. M3–M5 — subsequent releases

Additional estimates are engineering effort across both platforms after M2. Re-estimate from the measured pace and coverage of the first release. The rows below define the next usable workflows, with full dashboard parity outside these estimates.

| Release | Effort | Deliverables and repository starting points | Acceptance gate |
| --- | ---: | --- | --- |
| M3a · Landlord | 5–8 person-weeks | Implement landlord onboarding from [role steps](../src/lib/onboarding/steps.ts). Use `/api/dashboard/landlord/properties`, `/api/properties/[id]/photos/upload`, `/api/listings`, `/api/applications`, `/api/dashboard/landlord/rent` and `/api/invoices`. Add property and unit details, camera/gallery, draft validation, enquiries, application decisions and invoice status. | A landlord can publish an eligible unit and process a tenant application. Ownership checks, interrupted uploads, duplicate invoices and revoked access pass. |
| M3b · Agent | 4–7 person-weeks | Licence and profile onboarding, assignments, leads, assigned listings, schedule, viewings and deal status via `/api/dashboard/agent/*` and [agent access](../src/lib/agent-access.ts). Start with read-only commissions. | Reassign or expire a mandate while the app is open. Data disappears on refresh and subsequent actions fail safely. |
| M4 · Estate manager | 6–10 person-weeks | Organisation selection, buildings, units, tenant directory, service charges, maintenance and work orders via `/api/orgs/[id]/*`, `/api/dashboard/estate-manager/*` and `/api/maintenance`. Reuse [organisation scope](../src/lib/org-scope.ts). | Switch organisations without leaking documents, totals or conversations. Validate member restrictions, removed access and unit changes. |
| M5 · Separate estimates | Scope after M3 | Short-let reservations, agreement signature and evidence, server-calculated Remita stamp duty, wallet and withdrawals, offline private files, local biometrics and store subscriptions. Retain existing provider services, transaction state machines and admin operations. | Approve each flow independently with policy review, role checks, interruption handling and end-to-end evidence. |

### Final delivery checklist for every release

- [ ] Scope, owner, target users, excluded features and release identity recorded.
- [ ] New handlers have request/response fixtures, permission tests, metrics and a migration or fallback plan.
- [ ] Web regression results, mobile checks, both signed builds and device evidence attached to the release record.
- [ ] Provider sandboxes exercised, production credentials validated by environment, test data excluded.
- [ ] Support and incident owners can find a failed operation by request ID without reading sensitive content.
- [ ] Store metadata matches the shipped functionality. Reviewer flow, privacy and deletion links work.
- [ ] Previous-client compatibility, kill switches, rollback and post-release checks rehearsed.
