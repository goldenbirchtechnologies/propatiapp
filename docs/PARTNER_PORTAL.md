# PropatiBox partner portal

Visitors enter at `/partners` from the public navigation, the homepage business section or the company footer. The portal uses the existing public layout and supports English, Hausa, Igbo and Yorùbá.

| Route | Visitor | Optional account shortcut |
| --- | --- | --- |
| `/partners/agent` | Agent or broker | Agent |
| `/partners/manager` | Property manager | Estate manager |
| `/partners/landlord` | Landlord | Landlord |
| `/partners/lender` | Lender or loan officer | None |
| `/partners/builder` | Builder | None |
| `/partners/advertiser` | Brand or local advertiser | None |

## Request flow

1. Choose an industry, a goal and the area the business serves.
2. Provide a name and email. Business name and additional details are optional.
3. Review and edit the request, then submit. Keep the reference shown on the receipt.
4. Use the reference and email at `/partners/track` to check the current status and last update time.

Each industry keeps its own draft in the browser tab's session storage. Discarding or successfully submitting removes that draft. Visitors who block browser storage can still submit a request. A request never grants a role, publishes a listing or charges a fee. Signed-in visitors can open their existing dashboard.

## Operations

Administrators open `/dashboard/admin/partners` to filter requests by status or look up an exact reference. Select the email address to compose a personal reply. Save the status after reviewing or contacting the requester. A status change, its audit event and an email notification are written together. A stale edit returns HTTP 409 and queues no email.

## Email delivery

Each new submission queues one confirmation in the same transaction as the request. Each saved status change queues one update. Emails use the original submission language, include the reference and link to the tracking form. The link contains no personal details. The requester still needs their email address and reference.

Set `RESEND_API_KEY` and a verified `EMAIL_FROM` (or `RESEND_FROM`) on the server. Set `NEXT_PUBLIC_APP_URL` to the public origin. Redeploy after changing Vercel environment variables. With missing credentials the portal retains the queued messages without marking them sent.

After the response, a worker claims the new notice and checks up to three due retries. Opening the admin queue also processes due notices. Retries depend on portal activity. Each attempt reuses the notice ID as the provider idempotency key. A timestamp in `partner_emails.sent_at` indicates provider acceptance. Check Resend for delivery or bounce events. Investigate rows with six attempts and no acceptance before retrying manually.

| Endpoint | Access and effect |
| --- | --- |
| `POST /api/public/partners` | Rate-limited. Validates the industry and goal, normalises email and saves one request per submission UUID. An identical retry returns the same receipt. |
| `POST /api/public/partners/track` | Rate-limited. Requires both reference and email in the request body. Returns only reference, status and update time. |
| `PATCH /api/admin/partners` | Active admin only. Accepts a reference, current status and new status. Supported values are `received`, `reviewing`, `contacted` and `closed`. |

## Deployment

Apply `20261219113713_partner_requests` and `20261219131555_partner_email_outbox` in order before opening the portal. Both server-managed tables have row-level security enabled. Configure production Vercel KV for the public rate limiter and both Clerk keys for admin access. The build runs Prisma generation before Next.js compilation.

For a staging check, submit with test data, reload the draft before submission, then verify an incorrect email returns no status. Change the status from the admin queue and confirm tracking reflects the change. Check that a non-admin cannot open the queue or change a status.
