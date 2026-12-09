# Estate portfolio implementation audit

## Routes and components

- `/dashboard/estate-manager/portfolio` hosts `PortfolioWorkspace`, `PortfolioOverview`, `BuildingsWorkspace`, `UnitsWorkspace` and `ListingsWorkspace`. The `tab` query selects a view.
- `/portfolio/buildings/new` creates buildings; `/portfolio/buildings/[buildingId]` manages an existing building. `/units`, `/units/new`, `/units/[unitId]`, `/listings`, `/listings/new`, and `/bulk-import` are existing entry points used elsewhere and must remain reachable.
- `DashboardShell`, `ESTATE_MANAGER_NAVIGATION`, `workspace-navigation.ts`, and the active organisation context provide the shared shell and organisation selection.

## Data and APIs

- An organisation owns buildings and units. A building can optionally reference an organisation listing as its estate. A unit can reference a building and a legacy parent listing; existing records may have no building. The database enforces unique unit numbers per building.
- `/api/orgs/[id]/buildings` lists and creates buildings; `/buildings/[buildingId]`, `/units`, `/documents`, `/inspections`, and `/buildings/uploads` provide detail operations. `/api/orgs/[id]/units` and `/units/[unitId]` support existing unit flows. Building-scoped unit creation checks organisation management access, duplicates and plan limits.
- `/api/orgs/[id]/listings` lists organisation-linked listings. `/api/listings` provides marketplace creation and publication. Existing listing and unit relationships are used by applications, tenancy, and public listing pages and must be preserved.
- `BuildingDocument`, `BuildingActivity`, and `PropertyImport` support documents, audit activity, and import history. Prisma migrations and external file storage must remain compatible.

## Findings

- Portfolio and Buildings & Units have duplicate navigation. Building overview has useful live metrics but lacks a complete portfolio table.
- The bulk import screen simulates a successful import and does not write records. Its template and report buttons are inert.
- The shared listing view points to a missing estate-manager listing detail route. Listing creation currently selects units through legacy parent listings and does not cover all standalone buildings.
- Building creation exposes only a subset of fields supported by its API. Unit and listing availability have distinct fields and should not be conflated.
- Existing uncommitted changes include the portfolio workspace, navigation, schema and listing API. Preserve these changes when making edits.

## Redesign implementation notes

- Portfolio tabs and the legacy units/listings entry points lead to the consolidated workspace. Building detail and unit detail retain their routes; the unit detail API now provides scoped reads and updates.
- CSV and XLSX import is limited to 500 rows and 2 MB. Columns are mapped in the browser, validation is repeated on the server, and committing requires an unchanged, unexpired review. Imports use organisation-scoped records and a transaction; unit rows identify existing buildings by reference.
- New marketplace listings are created as drafts from available units in operational buildings. Publication rechecks availability and completeness. Unit and building availability changes suspend affected unit listings.
- Building documents uploaded through the redesigned interface use authenticated Cloudinary assets. Without Cloudinary credentials, private documents use the host temporary directory, which is suitable for local development only and is not durable across deployments. Existing public document URLs are retained for compatibility.
- Owners and administrators can explicitly link an eligible legacy listing to an available unit in the organisation. The listing retains its publication status. Estate anchors, shared listings and ambiguous multi-unit parents are protected from conversion; create a separate unit listing for those cases.
- An isolated PostgreSQL test organisation was used to exercise building and unit creation, legacy linking, publication and availability changes, imports, and organisation boundaries. Cloudinary delivery was not exercised in that local test.
