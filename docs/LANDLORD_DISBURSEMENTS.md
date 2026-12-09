# Landlord wallet disbursements

The estate manager disbursement screen transfers the landlord share of a cleared managed rent collection from the manager's custody wallet to that collection's verified landlord wallet. This is an internal wallet transfer, not a bank payout. The tenant collection has **not** already deducted WHT in this workflow.

## Deployment

1. Apply `prisma/migrations/20261208183000_landlord_disbursement_workflow/migration.sql` and `prisma/migrations/20261209120000_collection_wht_assessment/migration.sql` through the migration deployment process, then run `npx prisma generate`.
2. At `/dashboard/admin/disbursements/tax-review`, review each cleared collection against its invoice and tax evidence. Enter VAT treatment, separately documented reimbursements, the landlord's corporate and residency classification and validated TIN status, the payer's deduction duty and verified small-company status, and the calendar-month value if the small-company exemption may apply. No collection can be disbursed without this review. The browser cannot supply the rate or taxable base directly.
3. Set `DISBURSEMENT_AUTO_APPROVAL_LIMIT_NGN` to the gross NGN amount an estate manager may settle without administrator review. The default `0` requires administrator approval for every manager request.
4. Confirm that each landlord has an approved identity, an active NGN platform wallet, and a management fee mandate in `LandlordProfile.managementFeeType` and `managementFeeValue`.

## WHT calculation

The versioned rate table in `src/lib/nigeria-wht.ts` uses the [gazetted 2024 Deduction of Tax at Source Regulations](https://archive.gazettes.africa/archive/ng/2024/ng-government-gazette-dated-2024-10-02-no-168.pdf) for settlement dates in 2025 and 2026. Rent, hire or lease is 10% for all four recipient combinations in that schedule. The missing-TIN doubling rule applies to **non-passive** income, so it does not double the rent rate. The payer small-company exemption requires a verified small-company payer, a valid recipient TIN, and a verified calendar-month value no greater than ₦2 million under the 2024 regulations. An unverified exemption is never applied automatically.

The reviewed WHT base is the invoice total less VAT and separately documented reimbursements. If the invoice includes VAT at 7.5%, the review computes the taxable charge by dividing the amount after reimbursements by 1.075 using integer-kobo rounding. A stated VAT amount is accepted only from the reviewed invoice. The full invoice WHT is prorated across partial allocations of the landlord share, with cumulative rounding so the final allocation reconciles exactly. The platform fee, agent commission and management retainer do not reduce the invoice WHT base.

The [Federal Ministry of Finance announced](https://www.finance.gov.ng/post?slug=FEDERAL+GOVERNMENT+APPROVES) that the signed 2026 WHT regulations start on **1 January 2027** and raise the relevant monthly small-company threshold to ₦8 million. Their full gazetted rate schedule has not been approved in this application. The engine therefore blocks settlements dated 2027 or later until a reviewed 2027 schedule is added. A pending approval is rechecked at execution so a request cannot carry an old rate across the changeover.

The 2024 gazette says to double the prescribed rate for non-passive payments without a TIN. It does not state a universal 20% cap. An exceptional result above 20% is held for legal review rather than silently capped or paid.

## Ledger and audit

The source collection must have a matching successful `managed_collection` custody credit. Ownership, collection credit, wallet availability, approved tax review, tax-rule version, available source entitlement and custody balance are checked again inside the settlement transaction. Pending approvals reserve the requested gross custody allocation. On execution, the manager wallet sends the net amount to the landlord wallet; the retainer stays in the manager wallet and WHT stays reserved there pending remittance. Remittance to the tax authority is a separate operation and must reconcile that reserve.

The source tax review is immutable while a request is pending or a successful allocation exists. An administrator may reassess after all requests have been rejected, failed or reversed. The disbursement record snapshots its tax base, rate, version, exemption, management terms, approvals and linked wallet entries. Successful and pending gross allocations reduce the source's remaining eligible balance. Successful allocations that exhaust the landlord share move the source to `released`; a safe reversal reopens it.

An administrator reviews pending requests at `/dashboard/admin/disbursements`. Rejecting releases the reservation. A reversal requires the landlord wallet to still have the available net balance and writes two reversal wallet entries atomically. Receipts are available only to the manager, landlord or administrator after a successful transfer.
