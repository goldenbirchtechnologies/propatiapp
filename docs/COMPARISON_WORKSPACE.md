# Property comparison workspace

The public `/compare` page persists its working selection in the browser and loads up to four active listings. It does not create a separate property record. The `20261208120000_comparison_workflows` Prisma migration adds revocable share links, due diligence requests, and a partial unique index for active inspection slots. Apply that migration before using those write endpoints.

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/comparison?ids=id1,id2` | Public | Returns published listing fields and viewer-allowed verification references. Restricted document URLs are omitted for other viewers. |
| `GET /api/comparison?share=token` | Public, valid token | Returns only public comparison fields from a non-expired, non-revoked share. |
| `POST /api/comparison/export` | Public | Generates a multipage PDF from selected `ids`, `sections`, `differencesOnly`, and `includePhotos`. |
| `GET /api/comparison/shares` | Signed-in creator | Lists the creator's share records for revocation. |
| `GET /api/comparison/shares?token=...` | Public, valid token | Resolves a read-only share to listing IDs. |
| `POST /api/comparison/shares` | Signed in | Creates a random, hashed-token read-only link for one to four public listings, with optional expiry. |
| `DELETE /api/comparison/shares?id=...` | Share creator | Revokes a link. |
| `GET /api/comparison/due-diligence` | Signed in | Lists own requests; admins see the queue. |
| `POST /api/comparison/due-diligence` | Signed in | Requests a title search, independent survey, structural inspection, or deed review. |
| `PATCH /api/comparison/due-diligence/[id]` | Admin | Sets status, quote, expected days, required documents, and response note; notifies the requester. |
| `GET /api/inspection-bookings?listingId=...&date=...` | Public | Lists unavailable time slots without visitor details. |
| `POST /api/inspection-bookings` | Signed in | Creates a pending inspection request using the existing booking model. |
| `PATCH /api/inspection-bookings/[id]` / `DELETE /api/inspection-bookings/[id]` | Booking visitor | Requests a new slot or cancels a booking. |

The comparison report uses the listing's stated price period. Residential stamp duty is estimated from annualised rent only. Commercial lease duty and other charges remain unknown unless recorded. Uploaded documents are never treated as legal verification by themselves.
