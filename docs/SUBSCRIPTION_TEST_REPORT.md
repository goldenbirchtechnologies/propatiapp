# PropatiBox subscription test report

15 December 2026 · Run mxom3iag · Isolated PostgreSQL 17 · Clerk development · Paystack test

**Paystack verified nine successful payments worth ₦325,488.32 in test funds and one intentional decline.** No live charges were made. All four customer accounts ended with automatic renewal off. The test used VAT off. Five synthetic identities remain in the Clerk development instance. Only the local database assigned one of them admin privileges.

## Role results

| Role | Free limit reached | Result after payment |
| --- | --- | --- |
| Landlord | Third submitted property and third active listing each returned 403. Two listings remained active and the third stayed in draft. | Pro accepted property three and published the same draft. A fourth listing succeeded. Portfolio upgrade, scheduled downgrade, cancellation, rescheduling and a test renewal to Pro succeeded. |
| Agent | Direct property creation and direct listing creation returned 403. Assignment 21, lead 31 and the first boost were blocked. | Annual Pro accepted assignment 21 and lead 31. Two boosts succeeded and the third was blocked. The prorated Agency upgrade succeeded. |
| Estate manager | The second estate and unit 16 were blocked with one estate, one building and 15 units. | Starter accepted estate two and unit 16. Sixteen units were listed and published through the estate inventory handlers. Growth and Business upgrades succeeded. |
| Tenant | Direct property and listing creation were forbidden. Search six and application four were blocked. An incomplete profile also blocked application submission. | A decline retained Free. Successful payment alone retained Free. After setting a local verified-ID fixture the sixth search and fourth application succeeded. |
| Admin | Requesting admin on signup resulted in a tenant. Admin was granted only as an isolated database fixture. | The admin report listed the four initial payments. The billing screen displayed the transaction history. Admin purchase attempts were forbidden. |

## Paystack reconciliation

These are the final eight characters of each Paystack reference. All ten responses matched the original reference, amount, NGN currency, test domain and local invoice status. Prorated amounts reflect the time left at checkout. The renewal used an accelerated period end in the local database and the real test-mode reusable authorization.

| Reference suffix | Transaction | Amount | Result |
| --- | --- | ---: | --- |
| c0e3a62b | Landlord Pro monthly | ₦5,000.00 | Paid |
| bff048d8 | Estate Starter monthly | ₦25,000.00 | Paid |
| 4e179f9e | Verified Tenant | ₦2,500.00 | Declined |
| c19b8b28 | Agent Pro annual | ₦35,700.00 | Paid |
| 2d0406b1 | Verified Tenant retry | ₦2,500.00 | Paid |
| 20123603 | Agency upgrade | ₦117,299.66 | Paid |
| 7246051e | Portfolio upgrade | ₦9,999.00 | Paid |
| a43778d8 | Growth upgrade | ₦34,997.43 | Paid |
| 4ba70104 | Scheduled renewal to Landlord Pro | ₦5,000.00 | Paid |
| 6fa4bea7 | Business upgrade | ₦89,992.23 | Paid |

## Coverage and follow-up

- The normal local server launch was blocked by automatic approval review. The in-memory Next.js signup page timed out during the Clerk redirect. The test used [Clerk development signup](https://clerk.com/docs/guides/development/testing/test-emails-and-phones) in Chromium with reserved test emails, verified session tokens, and passed each verified identity into the app's onboarding and route handlers through a test adapter.
- The direct hosted checkout showed browser verification. The test resumed the same initialized transactions with [Paystack InlineJS](https://paystack.com/docs/developer-tools/inlinejs/) in Chromium. The application verified all payments through Paystack’s API. No mock payment responses were used for the transactions in this table.
- A browser harness rendered the subscription component with the role-specific API responses, exercised the return-reference effect and verified a receipt for each customer. A different customer’s receipt returned 404 and verifying their payment was rejected. Signed webhook events were replayed locally for the four prorated upgrades. Invalid signatures failed, duplicate events produced one paid invoice and one notification each.
- Test fixtures supplied agent mandates, approved photo records and tenant onboarding completion and ID verification. The tests exercised limits and retries through app handlers and PostgreSQL. They did not cover every ceiling of the higher tiers.
- Before release, repeat the complete browser journey on staging with middleware active, the actual registration and onboarding forms, agent invitation acceptance, media uploads, identity verification, the hosted checkout redirect, inbound Paystack webhook delivery and the scheduled cron trigger. The provider transactions and component checks do not establish those browser and deployment paths.

## Repeatable local regression checks

All 64 focused tests passed across 12 files. The new tests confirmed that a blocked listing update performs one write attempt and the unit limit now returns HTTP 403 with the same upgrade link as other quotas. Expiring an estate trial kept both estates and all 16 units accessible and blocked the next estate.

The role tests in [subscription-roles.test.ts](../tests/api/subscription-roles.test.ts) use fixture sessions and a disposable database with the billing migrations installed. They check the free limits, trial changes, expiry, role permissions and standard upgrade responses. The existing [billing integration tests](../tests/api/billing-integration.test.ts) exercise concurrency and mocked payment failure paths. These automated checks are separate from the provider test run above.

For a disposable migrated database on the project's test port 55486 only, set `BILLING_TEST_DB=local` and run `npx vitest run tests/api/subscription-roles.test.ts tests/api/billing-integration.test.ts tests/lib/plans.test.ts --maxWorkers=1`. These tests create synthetic records.
