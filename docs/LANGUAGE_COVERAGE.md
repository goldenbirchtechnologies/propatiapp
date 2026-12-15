# PropatiBox language coverage

15 December 2026 • **Release blocked**

All four dictionaries pass structural checks. Significant English UI remains, and no Nigerian-language copy has received professional review. No language is marked complete. This branch has not been deployed.

| Language | Catalog entries | Missing reference keys | Review |
| --- | ---: | ---: | --- |
| English (en) | 3,228 | 0 | Reference text, extraction incomplete |
| Yorùbá (yo) | 3,228 | 0 | Draft |
| Hausa (ha) | 3,228 | 0 | Draft |
| Igbo (ig) | 3,228 | 0 | Draft |

## What changed

- `next.config.js`, `src/i18n/`, `src/app/layout.tsx`, `src/components/providers.tsx` and `messages/*.json` supply next-intl request configuration, typed keys, server and client messages, root and home metadata, and left-to-right HTML. A missing or blank translation logs the locale and key and falls back to the English entry.
- The selector in `src/components/features/localization/locale-switcher.tsx` uses native language names. The server action saves a secure-in-production HTTP-only SameSite Lax cookie for one year and updates only the active signed-in user's existing `preferredLanguage` column. Creation paths accept only a validated language from the sign-up form. A saved profile takes priority over the visitor cookie, followed by English. No schema migration is needed.
- The visitor interface, auth forms, onboarding, dashboard shells, profiles, settings, notification views and selected module components use these messages. The selector does not navigate to a different route. Tabs check for changes on focus, broadcast and a two-minute interval when visible. No new roles or permissions were added.
- Number and date formatting uses Nigerian regional tags in migrated views. Payment amounts, transaction currencies, time zones, user-authored content, signed agreements, uploads and payment evidence remain authoritative. No document conversion or existing-record rewrite was run.

## Follow-up work

- Extended the shared interface copy used in property discovery, comparison, careers, marketing metadata, forms and dashboard actions. Only fixed public interface phrases were submitted for external draft translation. The 446 source phrases were sent to Google Translate with permission. The draft set was corrected in part and remains unreviewed. An offline model was tested on generic examples and its output was excluded due to meaning and language errors.
- Added department and ticket labels, tenant help topics, six FAQs and twelve built-in guides. Localized search restricts guides to the existing role and department before matching. Managed articles, private correspondence, reference codes and attachments are not translated.
- Added plain-text and HTML organization, ownership and property-manager invitations and reminders. They use the recipient's saved language where available and English for unknown recipients. Names, personal notes and token links are kept intact. Sensitive copy is still pending professional review.
- Added overview messages for tenant, landlord, agent, estate management and admin screens. Estate reports continue to use their original revenue categories for lookups. Translated occupancy, period filters, chart labels, work orders and empty states leave access checks in place.
- Extended the setup wizard, co-owner invitations, landlord submission, review, business checklist, verification reminders and configured role step labels. The documents themselves remain in their original language.
- Added listing, booking, saved-property, comparison, agent enquiry and mortgage controls. Comparison field labels and section names are localized at display time. Section identifiers, property values, loan terms and action codes stay unchanged.
- Added locale-aware short-let operations labels, status display, date and currency formatting for estate-manager operations. Filter and workflow values remain the original codes.
- Extended tenant security and MFA with locale-aware dates, recovery-code download copy, authenticator setup, passkeys, SMS backup, trusted devices and security policy labels. Security, identity and account-recovery wording remains draft pending professional review.
- Localized the public property-work modules and resource-directory cards. Internal route identifiers remain stable and only display labels are translated.

## Inventory and open work

[The per-file inventory](language-inventory.csv) covers 1,614 source files including 361 App Router pages. The initial scan flagged 24,617 occurrences. The current scan flags 17,563 occurrences of 13,228 distinct strings, including 7,828 occurrences in JSX text or display attributes. It identifies 6,650 direct static translation calls in 520 files, including 124 page files. Other pages inherit translated components. Direct call counts measure code locations, not the percentage of a page translated.

| File group | Files scanned | Direct calls | Candidates for review |
| --- | ---: | ---: | ---: |
| Public | 52 | 902 | 334 |
| Authentication, sign-in, registration and reset | 12 | 66 | 31 |
| Onboarding | 72 | 332 | 1,030 |
| Tenant | 108 | 683 | 1,960 |
| Landlord | 178 | 809 | 2,632 |
| Agent | 187 | 1,037 | 3,291 |
| Estate manager | 122 | 1,122 | 2,375 |
| Admin | 108 | 234 | 602 |
| Support | 25 | 189 | 77 |
| Shared dashboard | 35 | 111 | 206 |
| Verification | 73 | 131 | 551 |
| Messaging and notifications | 26 | 102 | 288 |
| Payment, SMS and email | 26 | 9 | 112 |
| Other APIs | 219 | 0 | 1,480 |
| Other shared files | 371 | 923 | 2,947 |

The scanner uses TypeScript syntax and filename heuristics. It now checks lowercase JSX words, extra card attributes, notices and feedback. Counts from earlier scans used narrower rules. It reports 475 occurrences separately, comprising 374 known configuration labels, 76 structured notification fallbacks, 19 brand names and 6 enum checks. It flags JSX, attributes, feedback, configuration, arrays, return values and templates. Some matches are proper names, internal errors, configuration labels already translated at render time or authoritative document text. Dynamic content and vendor screens can escape detection. Review the context before replacing each candidate. The inventory leaves every file pending review.

Remaining work includes long-form public and legal pages, listing and short-let details, application and booking workflows, onboarding instructions, role-specific tables, reports, charts, dialogs, support tools, validation, API errors, status labels, dates and accessibility text. Hosted Clerk screens and errors are only partially covered by application overrides. Financial, legal, identity and security terminology needs human review in all three draft languages before release.

### Examples of remaining interface copy

The inventory's `jsxOrAttribute` column isolates text in rendered elements and attributes for a first review. It is a subset of the candidate count. Check whether each element is active and whether it needs to preserve official wording.

| Screen or component | JSX and attribute hits |
| --- | ---: |
| Agent onboarding experience | 206 |
| Estate manager listing wizard | 156 |
| Short-let operations | 1 |
| Estate account settings | 108 |
| Tenant security and MFA | 23 |
| Agent agreement creation | 75 |
| Public terms of agreement | 73 |
| Admin global settings | 66 |
| Landlord listing creation | 57 |

## Communications

- Recipient-aware templates cover the app-issued password reset, agent invitation, selected verification emails, phone and MFA codes, and structured events for invoices, payments, agreement review and signing, maintenance and verification. Delivery preferences are respected by the existing multi-channel service.
- The inbox also localizes explicitly tagged notifications for payment confirmation, maintenance, inspection changes, support, account access, agent invitations and reservation conversations. The alert registry covers 61 kinds. There are 52 calls to alertData in 34 producers covering verification, payments, transfers, subscriptions, work orders, inspections, conversations and agreements. Producers retain English text for compatibility. Localized inboxes validate the structured payload and preserve property names, private messages, amounts and references. Other consumers reading raw database text can still display English. Older untagged records and user messages remain unchanged.
- Outstanding channels include provider-managed Clerk mail and SMS, some payment, subscription and payout emails, rent reminders, booking confirmations, application updates and announcements. Review any provider-side WhatsApp templates and verify SMS length and encoding with the provider. No live messages or payment requests were sent during language testing.

## Review records

`docs/language-review.json` is empty for all languages. Each language has 41 namespaces awaiting review. The release command checks both source candidates and reviews. It does not change the normal build or deploy the app.

For offline review, run `node scripts/i18n-check.cjs --review-pack tmp/language-review.csv`. This exports 11,516 catalog entries across all four languages with English text, translations, keys, status and namespace hashes. The file contains no production records. The export does not approve translations.

With explicit authorization for broad drafts, `node scripts/i18n-draft-all.cjs tmp/i18n-latest2.json tmp/i18n-all-drafts.json` generated drafts for all 13,228 distinct static source candidates in Yorùbá, Hausa and Igbo. The JSON is a review artifact only; it is not loaded into production catalogs automatically because source literals include identifiers, API contracts and protected wording.

After an actual review, record a namespace under its language code with the reviewer and the hash from `node scripts/i18n-check.cjs --hashes`. Use the object shape `{"reviewer": "<reviewer or approval reference>", "sha256": "<hash>"}`. The digest covers the locale, namespace, English source and corresponding translation. A change in either version invalidates the recorded review. The record tracks sign-off and cannot attest to a reviewer’s qualifications.

## Verification

- `npm run i18n:check` passes for all 41 namespaces, checking keys, empty or English-identical entries, interpolation, rendering and configured navigation labels. `npm run i18n:release` fails on both the source audit and outstanding reviews. An in-memory negative test detected a missing key, an extra key, English-identical text and a placeholder mismatch.
- `npm run i18n:audit` refreshes the CSV. For line-level findings, run `node scripts/i18n-audit.cjs --inventory tmp/i18n-after.json --strict`. Entries in `rows` contain file, line, kind and text. The `classified` array includes a reason for each separate finding. All four audit tests pass with `node --test scripts/i18n-audit.test.cjs`.
- `npx vitest run tests/components/i18n.test.tsx` passed 56 tests covering the selector, catalog parity, role links, profile reads and writes, visitor fallback, sign-in and sign-out simulation, saved time zone, references, currency, escaping and per-recipient notifications, guide visibility and search, and rendering invitation variants. Profile, session and delivery calls were mocked.
- The 12 tests in `tests/components/i18n-alerts.test.tsx` cover valid, legacy and malformed alerts in every locale. The 32 tests in `tests/components/i18n-workflows.test.tsx` cover role setup, comparison fields and listing actions. A further 20 tests in `tests/components/i18n-overviews.test.tsx` render the five dashboard overviews with simulated data for all four languages. They cover empty and unavailable states, agent approval, estate manager setup and admin statistics. All 120 focused tests passed.
- With Playwright and Chrome available, run `node scripts/i18n-browser.cjs http://localhost:3479` against a local visitor preview. Chrome verified English → Yorùbá → Hausa → Igbo → English, query and search preservation, 14 viewport widths from 320 to 1440 px, refresh, the visitor cookie, registration role and checkbox state. Keyboard selection and cross-tab synchronization also passed. In the mortgage calculator an edited loan term and rate survived each switch. The naira amount and route stayed unchanged. The browser intercepted the share action locally and checked the translated preview and numeric URL parameters. No estimate was sent.
- Run `node scripts/i18n-public-browser.cjs http://localhost:3479` to exercise About, Careers, How It Works, Press and Verification. The production preview passed in all four languages with the final paragraphs, job filters and original application links. It checked headings, selected metadata, and overall page widths at 320, 375, 768 and 1,440 px. It does not check every individual button or clipped label.
- The full Vitest suite passed 695 of 709 tests. The same 14 tests failed in the original checkout in building details, estate unit images, public agents, reports security and screening calls.
- A clean `npm run build` completed Prisma generation and the Next.js production build with 264 static pages. Local webpack caching was temporarily disabled to limit disk usage. Both visitor browser suites passed on the resulting local preview.
- The project skips type and lint validation during builds. A separate source check reported 88 TypeScript errors. All 88 matched earlier diagnostics by file and error code, including pre-existing agreement errors. A subsequent check of the updated listing, onboarding, comparison, estate and calculator files and their dependencies found 20 of those existing diagnostics and no new file/error-code pairs.
- Live authenticated role journeys, simultaneous physical devices, hosted sign-in, all modal and validation combinations, provider delivery and end-to-end financial flows remain unverified.
