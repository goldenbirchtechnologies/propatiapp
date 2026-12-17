# Electricity Management

## Current implementation

Electricity records use a shared provider-independent domain. Role dashboards read the same meter registry through `/api/electricity`, which scopes records to the signed-in user, owned properties, managed estate units, or current shortlet booking. The admin route `/api/admin/electricity/providers` exposes provider configuration without secret values.

The Prisma models cover providers and explicit capabilities, meter records, assignment history, verification attempts, reading quality, purchase lifecycle states, encrypted token storage, alerts, meter requests, tariffs, shortlet booking arrangements, and audit events. The existing `UtilityAllocation` model remains for utility billing and is not used as a meter registry.

Landlords and estate managers can register meters for their own property/estate records, review tenant meter requests, and enter manual opening, closing, or maintenance readings. Manual readings are labelled as such; a closing reading ends that active meter assignment and removes the former tenant's access. Tenants can request meter registration/correction and see only readings on meters actively assigned to them. Agent access is limited to assigned units with unit/tenancy management permission.

Vending, payment, and token delivery have independent persisted statuses. The RemitaConnect adapter now covers prepaid meter validation, prepaid vending, transaction requery, and token retrieval. Customer payment still runs through the existing Paystack checkout and Remita vending only starts after server-side payment verification. Token retrieval is purchaser-only (or admin) and uses AES-256-GCM with `ELECTRICITY_TOKEN_ENCRYPTION_KEY`. The key must be present in server-side deployment secrets before a purchase can be started.

## Provider activation gate

Remita is registered automatically as a connected provider when the RemitaConnect demo host and test secret are configured. The adapter uses only the reviewed prepaid product codes discovered from the Remita electricity catalogue. Remote monitoring remains unavailable because the Remita Vending Bills API does not provide the platform's live balance and readings contract. The Arotob entry remains disconnected until its authorised API/HES documentation, supported meter list, response contract, webhook details, and credentials are available.

Meter registration remains available as an unverified platform record. A user can validate a registered prepaid meter with Remita, pay through Paystack, and receive the encrypted Remita token in the purchase history. Remote balance, consumption readings, tariff lookup, and low-credit alerts remain unavailable; the dashboards do not show sample readings, simulated purchases, or zero-use values.

## Extension contract

Implement `ElectricityProviderAdapter` in `src/lib/electricity/providers/types.ts` for each authorised provider. Register an adapter in `src/lib/electricity/providers/registry.ts` only after contract review. Implement only operations and capabilities the contract confirms. Normalize provider responses to the internal types, persist provider references and lifecycle status, and encrypt any delivered token before writing it to `ElectricityTransaction.tokenCiphertext`. The Remita adapter is the first registered implementation.

Payment should call the existing Propatibox payment architecture and verify payment server-side before vending. A timeout must remain ambiguous until the provider transaction is queried; it must not trigger a second vending request. Do not retry an unknown vending result without reconciling the original provider reference.

## Remita vending flow

The flow is exposed through:

- `POST /api/electricity/meters/{id}/validate` — validates a registered prepaid meter against its reviewed DisCo product.
- `POST /api/electricity/purchases` — initializes Paystack payment for a validated meter and amount.
- `GET /api/electricity/purchases/verify?reference=…` — verifies the Paystack charge and starts one Remita vend.
- `POST /api/electricity/transactions/{id}/reconcile` — requeries an ambiguous Remita transaction; it never starts a second vend.

The demo configuration uses `REMITA_BASE_URL=https://api-gateway.remitademo.net`, `REMITA_API_SECRET_KEY`, and the reviewed Remita electricity catalogue. Configure `ELECTRICITY_TOKEN_ENCRYPTION_KEY` and `PAYSTACK_SECRET_KEY` in the server secret store before enabling customer purchases. Live Remita vending remains disabled until the live Connect gateway, merchant approval, and provider coverage have been separately validated.

## Migration

The additive migration is `prisma/migrations/20261212090000_electricity_management`. Run it through the normal Prisma migration workflow after reviewing the SQL and environment-specific deployment order.
