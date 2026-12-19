# Agreement signing

## Using the dashboards

Open Agreements and create a draft from a template or an upload. In **Signers and placement**, choose parallel signing or invite in order. The property owner and the counterparty are the first two parties. Add up to six additional people by role and active PropatiBox account email. One account can sign once per agreement. Assignment to a listing, preparation of a draft, or approval does not add a signature.

The PDF includes a signature sheet for every party. To also place a signature on a line within an existing document, choose the person and click the line on that page before submitting for review. Save changes and check the result. Rotated pages use the signature sheet. For Word files, review the converted PDF before approval.

Submit the draft, complete its configured approval and invite the signers. Each invited person receives an in-app notification and a link under **Your signing invitations**. Open the PDF, select Type name, Upload or Draw, check the placement and consent, then sign. Typed names must match the assigned account. Image files must be a legible PNG or JPEG up to 2 MB. After the last signature, use **Download signed PDF**. A partially signed preview is not the final copy.

## Deployment

- Install dependencies from the lockfile and apply the tracked migration `20261215154500_agreement_signing` through the project migration process. Use the direct database connection for migrations. Build with `npm run build`.
- The Prisma server role needs access to both new tables. Row-level security is enabled with no public policies. Use the application routes for access. Do not expose either table through client-side database credentials.
- PDF upload and generated templates work without a conversion service. DOC and DOCX require `AGREEMENT_CONVERTER_URL`, the base URL of a trusted private Gotenberg service with LibreOffice enabled. Isolate it from untrusted networks and restrict outbound requests. Without a converter, export to PDF before upload. The agreement upload endpoint accepts up to 20 MB subject to the host request limit. The landlord form caps files at 10 MB.
- Preserve the bundled Noto Sans and Dancing Script font files and PDF.js worker in the deployment. The agreement endpoints require the Node runtime.
- The signing workflow uses authenticated accounts and explicit electronic consent. It does not provide third-party identity certification, a digital certificate or a qualified electronic signature.

## Record handling

`AgreementUpload` preserves the original upload and, for Word, its converted PDF. New agreement uploads are private database records. Previously stored uploads require an owned document record and a matching Cloudinary raw file. `AgreementSigningFile` stores the original prepared PDF, the current stamped PDF, their hashes and field coordinates. Keep these tables covered by database backup and retention policies.

Signing checks the authenticated user, invitation, order, current hash and document status. A single transaction writes the new file, signature record, workflow, notifications and final integrity data. A concurrent signer who reviewed older bytes must refresh. The final file is returned without regeneration. Existing records with only historical signing metadata never get invented signature marks. If the original signed file cannot be recovered, prepare a fresh agreement for all parties to review and sign.

## Local checks

Run `npx vitest run tests/api/agreement-signing.test.ts` for PDF tests. The database cases use an isolated PostgreSQL instance at `127.0.0.1:56743/postgres` with user `postgres`. Apply the complete migration history so the immutability triggers are present. Set `AGREEMENT_TEST_DB=local` only in the test process. CI provisions this service separately from billing.

The suite uses disposable accounts and intercepts verification emails. Each signer verifies a fresh code against the current PDF hash. Tests check concurrent signing, replay, the database guard against overwriting a finalized file, and detection of a corrupted stamped copy. All payment lookups use simulated responses.
