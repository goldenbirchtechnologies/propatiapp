# Staging role QA

This run covers the protected Vercel Preview of the ecosystem workspace on 19 December 2026. It uses synthetic accounts, the Clerk test instance, the staging Supabase database and the staging Redis store. The deployment was built from the local workspace on top of `507227d5`. The base commit alone does not contain the deployed changes.

## Results after deployment

| Check | Result |
| --- | --- |
| Sign-in and dashboard routing | All five roles passed with real Clerk test sessions. |
| Dashboard pages and redirects | 80 of 80 passed, including 20 attempts to open another role’s dashboard. |
| Authenticated APIs | 35 of 35 returned the expected result, including permission denials. |
| Browser rendering | All five dashboard homes and one mobile workflow per role passed without page errors or horizontal overflow on the final build. |
| Public portals | 23 of 23 passed. External visitors still encounter Vercel protection. |
| Automated regression suite | 1,008 passed with no failures or skips. TypeScript and lint passed for the changed files. |

## Role checks

| Role | Checks performed |
| --- | --- |
| Tenant | Search for a sale and a rental, open each listing, save a home, view the shortlist, remove a save and download a monthly statement as a PDF. |
| Landlord | Register a property with a space, confirm it appears in the portfolio, create a rental draft and publish a synthetic sale listing. |
| Agent | Check listings, clients and the deal pipeline. Attempt to create a lead before assignment, create and read it with permission, then confirm revoking the assignment removes it from the list. |
| Estate manager | Create an organisation and open its settings, portfolio and ledger. Confirm an active member can select the workspace and a revoked member loses access. |
| Admin | Open the user directory, find the test accounts and check statistics, verification and reports. Confirm an admin without a seat cannot open the private estate workspace. |

Each account used a Clerk session. The Clerk test instance required an organisation selection before authentication could finish. Membership in this test organisation did not grant a seat in an estate workspace. The application admin role was granted only in the isolated test database.

The navigation checks covered each role’s home and the other four dashboard roots, plus eleven secondary routes per role. The manager’s reports redirected to the subscription page on the free plan, units redirected to the portfolio, and admin messages redirected to support. The browser checks used a 1152-pixel desktop viewport and a 390-pixel phone viewport for the home screens. One concurrent request timed out. Its isolated retry correctly redirected the tenant away from the landlord dashboard.

## Regression checks

1. Before the fix, a tenant could save a draft and see its details. The issue also occurred when the landlord withdrew a previously saved home. The new build returned 404 for new saves of the draft and hid its details from the existing shortlist. The tenant could remove it and use the slot to save an active listing.
2. The admin dashboard previously made a customer-only co-owner invitation request and received 403. The new build made zero such requests on admin home. The API continued returning 403 for an admin and 200 for all four customer roles.

## Limits

Email delivery was mocked. No real payment, payout, identity verification, signature or statutory submission was performed. Billing and signing fixture tests use disposable local PostgreSQL instances. See the [deployment guide](DEPLOYMENT.md) for the release procedure.

## Cleanup

The temporary admin was disabled and demoted. The five Clerk test accounts and their temporary organisation were removed. All five deletion callbacks arrived, and the matching database accounts, empty wallets, saved items, estate, property, listings, lead and assignment fixtures were cleaned up. The two local PostgreSQL processes were stopped.
