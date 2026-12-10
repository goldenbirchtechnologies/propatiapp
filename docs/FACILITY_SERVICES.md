# Facility & Services implementation

The tenant maintenance, emergency, and protocol pages share the existing `MaintenanceTicket` record and the facility tables introduced in `20261210120000_facility_services`. The migration must run before these routes are used against a database. It also enables RLS and revokes Supabase Data API access for the maintenance and facility tables; access goes through the authenticated Next.js API.

## Tenant access

- A tenant can select a location only through an active, fully signed agreement, an active `Space.currentTenantId` assignment, or an active legacy `Unit.currentTenantId` assignment. Dates on an assignment must cover the current date when present.
- Maintenance and incident submissions recheck the selected location on the server. Ticket detail, activity, evidence, and history routes check the tenant owner or current role and property permission.
- Estate managers need an organisation owner relationship or an active member grant with the relevant maintenance permission and listing scope. Agents need a current assignment with maintenance permission. Tenant status changes are limited to confirming completed work or reporting it unresolved.
- The older organisation ticket list, detail, creation, and update routes use the same property scope and action permissions. Status changes write an activity record. Ticket hard deletion is disabled so the audit trail remains available. Maintenance report and estate dashboard ticket feeds also respect the view scope.

## Service levels and property safety data

Service levels are property-specific `FacilityServiceLevel` records. Only approved levels dated no later than now appear in the protocol and can set ticket deadlines. `coverage` uses a structured Lagos working schedule, for example:

```json
{"days":[1,2,3,4,5],"start":"09:00","end":"17:00","holidays":["2026-12-25"],"timezone":"Africa/Lagos"}
```

Missing or invalid coverage creates **no deadline**. Acknowledgement, assessment, dispatch, arrival, and resolution are separate optional targets. The application does not infer a service promise from the ticket priority alone. SLA notifications and escalations require a scheduled worker and approved operating rules; they are not active in this implementation.

Property emergency contacts appear only when an active `FacilityContact` has a verification date. A `FacilitySafetyProfile` appears only after verification. An evacuation PDF appears only when its authenticated Cloudinary public ID and approval date are recorded. Protocol documents need approval metadata; private PDF downloads are authorised per property and use short-lived Cloudinary links. The operational team must validate sources and populate these records before they appear to tenants.
Document approval permits display; it does not by itself certify the issuing organisation. Expired documents are labelled as expired in the protocol view.

## Evidence and reporting

Tenant uploads accept JPG, PNG, WebP, and PDF files up to 10 MB each. File signatures are checked server-side. Cloudinary must be configured; uploads use the `authenticated` delivery type and are attached by owner-scoped evidence IDs after a ticket or incident commits. Unattached uploads can be removed; old unattached files are cleaned on later upload attempts. Incident reports remain text-capable when secure uploads are unavailable. In-app notifications are persisted for tenants on submissions, staff updates, and incident reports, and for currently authorised property staff on maintenance submissions and tenant ticket actions. Incident reports do not notify or dispatch responders. Email, SMS, and WhatsApp delivery is not asserted by these flows.

Tenant request and incident forms submit a stable submission key so a retry does not create a second record after an uncertain network response.
Incident `listingId` and `spaceId` are historical location identifiers captured at reporting time; the required tenant and location checks happen before the incident is saved.

## API endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/facility/context` | Authorised locations and approved property contacts, safety profile, service levels, and documents |
| `GET/POST /api/maintenance` | Paginated ticket list with combined filters, and request submission |
| `GET /api/maintenance/export` | Tenant-scoped CSV export of the current filters |
| `GET /api/maintenance/[id]` | Authorised ticket detail |
| `GET/POST /api/maintenance/[id]/activities` | Recorded activity and permitted comments or tenant actions |
| `PATCH /api/maintenance/[id]/status` | Authorised staff status transitions |
| `GET/POST /api/facility/incidents` | Tenant incident history and reporting |
| `POST /api/facility/evidence` | Private upload |
| `GET/DELETE /api/facility/evidence/[id]` | Authorised download or removal of an unattached upload |
| `GET /api/facility/maps/[id]` | Authorised approved evacuation PDF |
| `GET /api/facility/documents/[id]` | Authorised approved protocol PDF |

Contractor verification, quotations, charges, warranties, operational dispatch, appointment confirmation, and external notification channels require their own approved records and workflows. The tenant pages show unavailable or unrecorded states for these instead of simulated events.
