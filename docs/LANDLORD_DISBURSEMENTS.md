# Landlord wallet disbursements

The estate manager disbursement screen transfers the **landlord share of a cleared managed rent collection** from the manager's custody wallet to that collection's verified landlord wallet. It is an internal platform wallet transfer, not a bank payout or a Paystack transfer.

## Deployment

1. Apply `prisma/migrations/20261208183000_landlord_disbursement_workflow/migration.sql` through the normal Prisma migration deployment process, then run `npx prisma generate`.
2. Set `DISBURSEMENT_WHT_RATE_PERCENT` to the approved percent, including `0` for an explicitly exempt policy. Set `DISBURSEMENT_WHT_BASE` to `gross` or `retainer` according to that policy. Without both values, the API blocks disbursements. Do not infer a rate from other landlords.
3. Set `DISBURSEMENT_AUTO_APPROVAL_LIMIT_NGN` to the gross NGN amount an estate manager may settle without administrator review. The default `0` requires administrator approval for every manager request.
4. Confirm that each landlord has an approved identity, an active NGN platform wallet, and a management fee mandate in `LandlordProfile.managementFeeType` and `managementFeeValue`. An unconfigured mandate blocks settlement. Percentage values are percentages, while fixed values are NGN per source collection and are prorated across partial disbursements.

The source collection must have a matching successful `managed_collection` custody credit. Source ownership, balance, wallet availability, and configuration are checked when previewing and again inside the settlement transaction. Pending approvals reserve the requested gross amount. On execution, the manager wallet sends the net amount to the landlord wallet; the retainer stays in the manager wallet and WHT stays reserved there pending remittance. Remittance to the tax authority is a separate operation and must reconcile that reserve.

An administrator reviews pending requests at `/dashboard/admin/disbursements`. Rejecting releases the reservation. A reversal requires the landlord wallet to still have the available net balance and writes two reversal wallet entries atomically. The original record remains in history with `reversed` status. The receipt route is available only to the manager, the landlord, or an administrator after a successful transfer.

The disbursement record is the audit source for gross allocations, terms, approvals, status, and linked wallet ledger entries. The source's remaining eligible balance subtracts successful and pending gross allocations, preventing a collection from being allocated twice.
When successful gross allocations exhaust the landlord share, the source collection moves to `released`. A successful reversal reopens that source for the remaining entitlement.
