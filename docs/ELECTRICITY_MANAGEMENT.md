# Electricity Management

## Current implementation

Electricity records use a shared provider-independent domain. Role dashboards read the same meter registry through `/api/electricity`, which scopes records to the signed-in user, owned properties, managed estate units, or current shortlet booking. The admin route `/api/admin/electricity/providers` exposes provider configuration without secret values.

The Prisma models cover providers and explicit capabilities, meter records, assignment history, verification attempts, reading quality, purchase lifecycle states, encrypted token storage, alerts, meter requests, tariffs, shortlet booking arrangements, and audit events. The existing `UtilityAllocation` model remains for utility billing and is not used as a meter registry.

Landlords and estate managers can register meters for their own property/estate records, review tenant meter requests, and enter manual opening, closing, or maintenance readings. Manual readings are labelled as such; a closing reading ends that active meter assignment and removes the former tenant's access. Tenants can request meter registration/correction and see only readings on meters actively assigned to them. Agent access is limited to assigned units with unit/tenancy management permission.

Vending, payment, and token delivery have independent persisted statuses. Token retrieval is purchaser-only (or admin) and uses AES-256-GCM with `ELECTRICITY_TOKEN_ENCRYPTION_KEY`. The key must be present in server-side deployment secrets before token storage or retrieval is enabled.

## Provider activation gate

No provider adapter is registered yet. The Arotob entry is displayed as disconnected while its authorised API/HES documentation, confirmed meter and DisCo coverage, response contract, webhook details, and credentials are unavailable. No endpoints or response fields are assumed. Provider records and capabilities stay disconnected/disabled until an implementation has been verified and deployed.

As a result, meter registration is available as an unverified platform record, while meter verification, vending, payment initiation, remote balance, consumption readings, tariff lookup, low-credit alerts, and provider reconciliation remain unavailable. The dashboards label those services as unavailable; they do not show sample readings, generated tokens, simulated purchases, or zero-use values.

## Extension contract

Implement `ElectricityProviderAdapter` in `src/lib/electricity/providers/types.ts` for each authorised provider. Register the adapter in `src/lib/electricity/providers/registry.ts` only after contract review. Implement only operations and capabilities the contract confirms. Normalize provider responses to the internal types, persist provider references and lifecycle status, and encrypt any delivered token before writing it to `ElectricityTransaction.tokenCiphertext`.

Payment should call the existing Propatibox payment architecture and verify payment server-side before vending. A timeout must remain ambiguous until the provider transaction is queried; it must not trigger a second vending request. Do not retry an unknown vending result without reconciling the original provider reference.

## Migration

The additive migration is `prisma/migrations/20261212090000_electricity_management`. Run it through the normal Prisma migration workflow after reviewing the SQL and environment-specific deployment order.
