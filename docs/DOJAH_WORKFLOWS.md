# Dojah verification workflows

PropatiBox uses Dojah EasyOnboard as the hosted collection surface. The app
does not render NIN, BVN, or TIN inputs for identity verification, and the
server chooses the widget flow from the authenticated role.

## Role mapping

| Role | Server-selected flow | What it covers |
| --- | --- | --- |
| Tenant | `NEXT_PUBLIC_DOJAH_TENANT_WIDGET_ID` | Government identity; BVN only when the Paystack settlement flow requires it |
| Landlord | `NEXT_PUBLIC_DOJAH_LANDLORD_WIDGET_ID` | Landlord or authorised representative identity; business checks only for an entity landlord |
| Agent | `NEXT_PUBLIC_DOJAH_AGENT_WIDGET_ID` | Agent identity; professional licence/agency review remains a separate review |
| Estate manager | `NEXT_PUBLIC_DOJAH_ESTATE_MANAGER_WIDGET_ID` | Representative identity and, if configured in the Dojah flow, business/KYB checks |
| Admin | `NEXT_PUBLIC_DOJAH_ADMIN_WIDGET_ID` | Staff identity for privileged access |

The Dojah dashboard must contain one EasyOnboard flow per role. The widget IDs
are public identifiers, but they are still selected on the server so a client
cannot replace a role's flow with a weaker widget.

## Exact EasyOnboard dashboard setup

Create these flows under the same Nigeria app. Use `NG` as the country, enable
automatic review with manual-review fallback, enable webhook notifications, and
enable multi-device continuation. Publish each flow only after testing its
success, pending, rejected, and abandoned outcomes.

| Flow name | Pages to enable | Fraud checks | Env variable |
| --- | --- | --- | --- |
| `PB-NG-Tenant-KYC` | Government identity | User-data match, duplicate-ID detection, IP/device screening | `NEXT_PUBLIC_DOJAH_TENANT_WIDGET_ID` |
| `PB-NG-Landlord-KYC` | Government identity, liveness | User-data match, duplicate-ID detection, AML screening, IP/device screening | `NEXT_PUBLIC_DOJAH_LANDLORD_WIDGET_ID` |
| `PB-NG-Agent-KYC` | Government identity, liveness | User-data match, duplicate-ID detection, AML screening, IP/device screening | `NEXT_PUBLIC_DOJAH_AGENT_WIDGET_ID` |
| `PB-NG-Estate-Representative-KYC` | Government identity, liveness | User-data match, duplicate-ID detection, AML screening, IP/device screening | `NEXT_PUBLIC_DOJAH_ESTATE_MANAGER_WIDGET_ID` |
| `PB-NG-Admin-Staff-KYC` | Government identity, liveness | User-data match, duplicate-ID detection, AML screening, IP/device screening | `NEXT_PUBLIC_DOJAH_ADMIN_WIDGET_ID` |

For government identity, allow the Nigerian identity types enabled for the
account. Do not make BVN mandatory in any role flow.

## Standalone BVN flow

When Paystack explicitly requires BVN for a landlord, agent, or estate-manager
payout account, the payout validation screen launches a separate Dojah widget:

1. Configure a standalone BVN/identity widget in Dojah and set
   `NEXT_PUBLIC_DOJAH_BVN_WIDGET_ID` plus
   `NEXT_PUBLIC_DOJAH_BVN_WIDGET_TYPE` (normally `identification`).
2. PropatiBox creates a `VerificationAttempt` with purpose `paystack_bvn` and
   waits for the signed Dojah result.
3. Only a masked/hash-backed `VerifiedCredential` and provider reference are
   persisted. The raw BVN is never accepted from the browser.
4. The Paystack server route resolves the verified BVN from Dojah just-in-time,
   sends it only to Paystack for the compliance request, and discards it.

This standalone widget is an on-demand money-rail requirement, not a hidden
step in tenant, landlord, agent, estate-manager, or admin onboarding.

Create two additional non-person flows where the Dojah account supports them:

| Flow name | Purpose | Env/configuration |
| --- | --- | --- |
| `PB-NG-TIN` | TIN verification for official tax/stamp-duty readiness | `NEXT_PUBLIC_DOJAH_TAX_WIDGET_ID` |
| `PB-NG-Business-KYB` | CAC/RC, company identity, and business status | Keep linked to a specific business/legal-subject ID before enabling automatic approval |

The business flow must not update `UserKyc` or `User.idVerified`. Its signed
webhook must update the targeted `BusinessVerification`, `BusinessProfile`,
`Organisation`, or company `LegalSubject` only. Personal representative KYC and
business KYB are two separate approvals.

Recommended confirmation messages:

- Success: “Verification submitted. PropatiBox will unlock the role features when the signed provider result is approved.”
- Pending/manual review: “Your verification is under review. You do not need to submit your identity details again.”
- Rejected: “We could not approve this verification. Retry from the Dojah widget or contact support.”

These settings correspond to Dojah’s EasyOnboard flow pages, fraud-check rules,
automatic/manual review, and webhook notification controls. The provider’s
dashboard controls the actual page availability, so confirm the exact NIN/BVN,
liveness, AML, and business products enabled for the PropatiBox account before
publishing.

## Tax and business verification

TIN is a separate purpose, not part of every user's identity check. The tax
screen launches the widget configured by `NEXT_PUBLIC_DOJAH_TAX_WIDGET_ID` and
records only a masked value, one-way hash, provider reference, and verification
status in `VerifiedCredential`.

CAC/RC verification is entity-level. The business verification route checks the
existing linked business/legal subject against Dojah and stores the comparison
result and audit hash. It must not be treated as the user's personal KYC
approval. A business EasyOnboard flow may be added later, but it must be linked
to a specific entity before its webhook can approve that entity.

## Webhook and downstream rails

1. The client asks `/api/verification/dojah/initiate` for a reference.
2. The server resolves the role (or tax purpose), creates a `VerificationAttempt`, and returns the approved widget ID.
3. The widget collects the configured data at Dojah.
4. The signed Dojah webhook is the source of truth. It updates KYC status and stores only a check summary and payload hash.
5. Approved identity results can provision Paystack. BVN is passed to Paystack only in the server-side hand-off and is not sent to the browser.
6. Remita stamp-duty payment reconciliation continues to use the agreement/order/RRR and payer contact details; it does not use BVN or TIN as the payment key.

If the role-specific widget ID is absent, initiation fails closed with
`DOJAH_ROLE_FLOW_NOT_CONFIGURED` instead of silently using a generic flow.
