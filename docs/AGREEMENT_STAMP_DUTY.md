# Agreement stamp duty

## Dashboard workflow

Open Agreements and select the signed file. After the final signature, a principal party can request an assessment for a chargeable agreement. The app checks both parties' verified tax credentials for live assessments. Record the official Rev360 assessment reference and, if supplied, the Remita retrieval reference (RRR). A matching assessment can receive its RRR later. A repeated submission cannot replace an existing RRR or reopen a settled payment.

Use **Check payment** for an existing RRR. An administrator can also reconcile it from **Stamp duty follow-up**. Invited signers and authorized agents and managers can monitor progress and download the final files.

Payment confirmation leaves a live order in **Payment verified**. Obtain the authority PDF through the relevant authority process. In Admin → Agreements → Stamp duty follow-up, check the number, payer, property, amount, RRR and signed agreement against the authority record before attaching the original certificate. The attachment records the administrator and issuance time. Remita payment confirmation alone cannot create an official certificate.

The downloadable package contains the signed pages, a PropatiBox verification page and the certificate pages. The unmodified signed PDF and certificate are separate downloads. Use the unmodified files to verify any embedded digital signatures. The QR code checks PropatiBox's stored file hashes. Compare the displayed SHA-256 value with the hash of the complete downloaded PDF. The QR code does not authenticate the authority itself.

## Extraction

Generated agreements use their saved terms. PDF uploads use embedded text, with bundled English Tesseract OCR for scans. Word uploads use the configured document converter before extraction. The reader checks up to 15 pages, including up to 3 scanned pages, with a time budget. Verify all values, particularly dates, annual versus monthly amounts and the property. OCR never supplies signatures or determines payment status.

`AGREEMENT_OCR=disabled` skips raster OCR. `AGREEMENT_OCR=ocr-space` with `OCR_SPACE_API_KEY` explicitly permits the original or converted PDF to go to OCR.Space when local reading produces no text, up to 5 MB. Enable that option only where document processing permissions allow it.

## RemitaConnect demo

For the [RemitaConnect Collections API](https://api.remita.net/#1918f57b-4fc3-4c61-8ceb-8224b96af663), use the RemitaConnect test secret in `REMITA_API_SECRET_KEY`. The server sends the documented `secretKey` header to `https://api-gateway.remitademo.net/api/v1`. Set `REMITA_CONNECT_BASE_URL=https://api-gateway.remitademo.net` or use the same origin in `REMITA_BASE_URL`. Keep the merchant ID empty for this channel and disable `REMITA_MOCK`. The public key and the first-generation `REMITA_API_URL` do not authenticate these endpoints. This channel is disabled in production.

Run `npm run remita:discover` or open **Admin → Agreements → Check catalogues**. Both use the same read-only discovery logic. The admin route is `POST /api/admin/remita/discover`. It checks the biller list, tax categories, candidate billers and their stamp duty products, then reports electricity providers and available products separately. A failed or incomplete lookup is reported explicitly. HTTP 401 means the gateway did not authenticate the request. A Remita response status of `06` means the gateway rejected the source IP. Do not whitelist a private `192.168.x.x` address unless Remita explicitly confirms that it is the address used by their gateway. Never send keys in support messages or logs.

Review the actual payee and product before configuring an authority. Set `REMITA_CONNECT_STAMP_LIRS`, `REMITA_CONNECT_STAMP_NRS` or `REMITA_CONNECT_STAMP_SIRS_<STATE>` to the returned `billerId:billPaymentProductId` pair. Category codes and first-generation merchant service IDs are distinct. Discovery never sets these values automatically. Products with required or validated custom fields, a mismatched fixed amount or an unsupported currency need individual integration before invoicing.

Remita status `96` means **System malfunction**. If catalogue listing succeeds but every `GET /biller/{billerId}/products` request returns `96`, the biller IDs are not the cause. Retry later and provide Remita the timestamp, gateway host and sample biller ID. Do not configure a stamp-duty product or initiate an invoice until at least one product lookup returns status `00`.

The assessment request creates a local record. It makes no request to generate a Remita bill. When a party records the RRR, the Connect demo stores the mapped biller and product for the subsequent lookup. The linked order, biller, reference, amount, currency and paid status must match. The demo issues only marked samples. Use synthetic parties and agreements. Before enabling any live channel, verify with the provider how its lookup returns the order identifier stored with the assessment. Local tests supply that match with a simulated provider.

The [Vending Bills API](https://api.remita.net/#66af5bef-13b5-432f-a73a-2031f1516620) documents electricity meter validation, purchase and transaction requery. Only catalogue discovery is enabled here. Before activating the electricity provider, verify product coverage, meter validation, payment authorization, duplicate prevention, token and unit delivery, and recovery from pending transactions with the provider.

## Configuration and rollout

- Apply the full reviewed migration history before testing, including signing, assessment, credential and integrity changes. Run `npm run build` to regenerate Prisma Client and compile Next.js. Reconcile existing payment records without bound evidence before further processing.
- For isolated local tests set `REMITA_MOCK=true`. Use **Simulate payment** to generate a labelled sample. Production refuses this mode. The Remita demo environment also produces sample documents only.
- Set `NEXT_PUBLIC_APP_URL` to the public HTTPS origin for QR verification. Configure the merchant ID and API key for the RRR API, base URL and approved service types. Credentials for other Remita products are not interchangeable. The federal service retains the database key FIRS. State services use LIRS or SIRS plus the state suffix. There is no generic fallback biller.
- Validate the authority, taxable base, rates, thresholds, term bands and exemptions with the collecting authority before enabling a live channel. The [configured estimate](../src/lib/stamp-duty-rules.ts) and [supported instruments](../src/lib/stamp-duty-service.ts) determine the application workflow. Test a zero estimate, an individual assessment and a chargeable agreement separately.
- Verify the merchant's integration against [Remita's reference implementation](https://github.com/RemitaPaymentServices/remita-rrr-generator-status-dotnet). Test invoice generation and verification with the demo merchant. If the merchant provides a checkout link, configure `REMITA_CHECKOUT_URL` with the `{rrr}` token and the matching gateway origin. Otherwise the payer can enter the RRR on Remita.
- Confirm the callback contract before enabling notifications. The existing webhook convention uses a hex SHA-512 of the raw request followed by the API key in `x-remita-signature`. A valid notification triggers a fresh server-side status lookup. This route never trusts callback payment claims or document URLs. Manual **Check payment** calls the same verifier.
- For production use `REMITA_BASE_URL=https://login.remita.net` and explicitly set `REMITA_LIVE_ENABLED=true` after validation. Test live merchant onboarding separately. Never point local tests at a real merchant.

## API

| Method and path | Purpose |
| --- | --- |
| GET /api/stamp-duty/quote?agreementId=… | Role-aware quote, reference and status |
| POST /api/stamp-duty/initiate | Request an assessment with agreementId, amount and hash from the current quote |
| POST /api/stamp-duty/assessment | Record agreementId, assessmentReference and optional rrr |
| POST /api/stamp-duty/adjudication | Request review of an exempt agreement or confirm it as an administrator |
| POST /api/stamp-duty/verify | Reconcile agreementId and rrr with the provider |
| POST /api/webhook/remita | Authenticated payment notification |
| POST /api/stamp-duty/certificate | Admin multipart upload with agreementId, rrr, number, file and confirmed=yes |
| GET /api/stamp-duty/download?agreementId=… | Stamped signed PDF. Add file=certificate for the original certificate or view=1 for inline display |
| GET /api/stamp-duty/verify/{hash} | Public record check without names, addresses, payment details or document access |
| GET /api/agreements/{id}/pdf | Original signed PDF |

## Local tests

Use a disposable PostgreSQL database at `127.0.0.1:56743/postgres` with the current schema. Set `AGREEMENT_TEST_DB=local` and run `npx vitest run --maxWorkers=1 tests/api/agreement-signing.test.ts tests/lib/remita-connect.test.ts tests/lib/agreement-ocr.test.ts tests/lib/stamp-duty.test.ts`. The database tests write test accounts, files and agreements and intentionally corrupt test files to verify rejection. The merchant fetch is stubbed. No money is transferred.
