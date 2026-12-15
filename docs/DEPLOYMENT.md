# PropatiBox production deployment and recovery

This is the operational handoff for production. It records the checks that must be evidenced before a release is signed off; it does not treat a configured value or a successful local build as proof of an external account approval.

## Release sequence

1. Run `npx prisma generate && npx prisma migrate deploy` against a staging Supabase project.
2. Run `npm test` and the focused legal-integrity tests.
3. Run `npm run build` with production-like environment variables.
4. Apply the same migrations to production during the approved change window.
5. Verify `https://propati.ng/api/health`, Clerk sign-in, a signed agreement download, stamp-duty verification, and an admin evidence-pack export.

## Domain and TLS

- `propati.ng` and `www.propati.ng` must resolve to the approved Vercel project.
- `api.propati.ng` must resolve to the approved API deployment if a separate API origin is used.
- Vercel must show the domains as valid and TLS certificates as issued before DNS is considered complete.
- Verify HTTP redirects to HTTPS, HSTS, certificate expiry, Clerk allowed origins, webhook URLs, CORS, and Paystack callback URLs after DNS propagation.
- Record the Vercel project, DNS-zone owner, registrar account owner, certificate check date, and expiry date in the release ticket.

## Supabase PITR restore drill

1. Confirm PITR is enabled and record the retention window in the change ticket.
2. Select a timestamp containing a known synthetic agreement, signature, evidence pack, and payment fixture.
3. Restore to a new Supabase project. Never overwrite production during the drill.
4. Apply environment variables to a temporary deployment and run `npx prisma migrate deploy` only if the restored schema requires pending migrations.
5. Verify row counts, legal-integrity verification endpoints, evidence export, and a representative user journey.
6. Record restore start/end timestamps, RPO, RTO, missing records, and the person who approved the result.

## Operational ownership

| Responsibility | Primary role | Backup role | Evidence location |
|---|---|---|---|
| Incident response | Engineering Lead | Backend Engineer | Incident ticket |
| Database/PITR | Backend Engineer | Engineering Lead | Recovery drill |
| Privacy requests | Data Protection Officer | Engineering Lead | DSAR register |
| Legal agreement integrity | Legal Operations owner | Engineering Lead | Integrity verification receipt |
| Domain/TLS/DNS | Platform owner | Engineering Lead | Release ticket |
| CAC/company records | Company secretary / legal owner | Engineering Lead | Corporate records |

Named people, external account ownership, and approvals must be filled in by the operating team; the repository cannot safely invent them.
