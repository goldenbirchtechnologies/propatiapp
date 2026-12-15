# Compliance and legal-integrity sign-off

## Legal-integrity release criteria

- Agreement bytes are hashed at every signing step and verified against the signature sequence.
- An immutable agreement cannot be unlocked by an API route or direct database update without an approved new version.
- Evidence exhibits and custody entries are hashed deterministically; sealed packs are append-only and export a verifiable manifest.
- Document versions have content hashes and chain hashes; legal-hold documents reject version changes.
- The focused test suite proves a one-byte PDF change, altered signature binding, altered custody entry, sealed-pack mutation, and concurrent signing are rejected.

## NDPR retention and deletion procedure

1. Log the request with received date, requester identity, scope, legal basis, and assigned DPO.
2. Export the requester’s personal data before mutation when access or portability is requested.
3. Place related documents and agreements on legal hold when a dispute, statutory record, payment record, or court matter requires retention.
4. For data eligible for erasure, deactivate the Clerk account, revoke sessions, delete or anonymise direct identifiers in Prisma, remove private Cloudinary objects, and clear transient OTP/session data.
5. Preserve only the minimum legally required record, replacing names/emails with an irreversible deletion token and recording the reason and retention expiry.
6. Verify that the deleted identity cannot authenticate, appear in public listings, or be returned by profile/search APIs.
7. Record completion, exceptions, legal hold references, and reviewer approval in the DSAR register. Target completion: 30 days unless a documented lawful extension applies.

## External approvals still requiring evidence

| Item | Required evidence | Owner |
|---|---|---|
| CAC registration | Certificate/RC record and approved company details | Company secretary / legal owner |
| NDPR governance | DPO appointment, privacy notice, DSAR register, retention schedule | DPO |
| PITR | Successful restore drill with RPO/RTO | Backend/platform owner |
| Domain and SSL | DNS/Vercel validation and HTTPS/HSTS check | Platform owner |
| Operations | Named primary and backup owners with escalation channel | Engineering Lead |
