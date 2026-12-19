# PropatiBox homepage redesign | One address, four workspaces

Design and implement the public homepage at `/` as a product designer, copywriter and motion engineer. Read `PRODUCT.md`, `DESIGN.md`, `src/lib/portal-registry.ts`, `src/lib/workspace-navigation.ts` and the current public and dashboard components first. Preserve existing work.

**Sell PropatiBox as a property workspace and marketplace for Nigeria.** A landlord with occupied flats, an agent with viewings booked, an estate manager running several buildings and a tenant who moved in months ago should each find a reason to use the app today. Give property seekers a direct route to search from the first screen.

Tell one story through the page. The workspace shows who does the work. The public tools help people choose a property and the right professional. Listings let them act on that choice. Agreements, payments and repairs give them reasons to come back. Each section should contain something a visitor can actually do.

## 1. Open with the work people do

Use this as the English copy direction.

**Headline** — One address. A workspace for every role.

**Supporting line** — Manage viewings, sign agreements, track rent and get repairs moving. PropatiBox connects landlords, agents, estate teams and tenants across Nigeria.

**Primary action** — “Get started” opens `/sign-up` for visitors. “Open my workspace” takes signed-in users to `/dashboard`.

**Secondary action** — “Browse properties” links directly to `/properties`. Keep “Compare plans” easy to find.

Under the shared header, compose a single editorial spread. Use five columns for the headline and actions, seven for an interactive product demonstration. Put all four role names and their benefits in view immediately. On phones, place the role selector directly below the headline and actions, followed by the active preview. Keep the preview legible at native size.

### The demonstration — Flat 4B, Yaba, Lagos

Draw one distinctive apartment building with deep balconies, a shaded stairwell, a courtyard wall and a rooftop water tank. Use the existing landlord `_portfolio/Architecture.tsx` as a visual starting point. Highlight one flat. Directly beneath the drawing, show a precise, readable slice of the actual workspace. Keep the building, unit label and frame in place as the visitor changes roles. Mark the whole scene **Interactive example**. Use fictional, consistent data and no personal details.

Give each role an outcome, a concrete screen and a next action. Start with Landlord. Use four selectable text rows on desktop and a compact two-by-two choice group on mobile. The preview changes only on selection. Each choice must be understandable before it is selected.

| Role and visible benefit | What the preview shows | Supporting sales copy | Visitor action |
| --- | --- | --- | --- |
| **Landlord** · See who has paid | Flat 4B · ₦2,400,000 a year · Rent received. Show a neighbouring vacant unit for context. | See vacancies, assign an agent, review applications and follow rent, arrears and renewals across your properties. | Manage my properties |
| **Agent** · Keep viewings on track | A Flat 4B enquiry beside a Saturday viewing at 11 am and its follow-up. | Market assigned properties, organise client enquiries and follow each deal through your pipeline to its commission record. | Organise my deals |
| **Estate manager** · See what needs attention | Building B → Flat 4B → Kitchen tap leaking. Show the assigned team member’s role and current repair status. | Run buildings and units, coordinate residents and contractors, track service charges and give team members access to the properties they manage. | Set up my estate |
| **Tenant** · Manage life after move-in | Flat 4B · Signed agreement · ₦2,400,000 rent receipt · Kitchen tap repair in progress. | Apply for a home, sign your agreement, find receipts, buy electricity for a supported meter and follow repairs from your phone. | Manage my tenancy |

Use the role-specific action in place of “Get started” once a visitor chooses a role. Link to `/sign-up?role=<id>` and `/pricing?role=<id>` using the existing IDs `landlord`, `agent`, `estate_manager` and `tenant`. The preview illustrates different moments in the flat’s history. It never switches the visitor’s account or grants access. Signed-in users always retain “Open my workspace”.

## 2. Put the decision tools directly below the hero

**“Before you book a viewing”**

Give **Compare properties**, **Mortgage calculator** and **Find an agent** a permanent place in the body of the homepage, in that order. Each gets a visible benefit, a direct link and a working preview. Keep all three available regardless of the role selected above. Visitors can use them without first choosing an account type.

Design this as three ruled text rows on the left and one shared working area on the right. The row label selects a preview. A separate, clearly labelled arrow link opens the full tool in one step. Default to Compare. On phones, put the active preview beneath its row and keep each tool name, benefit and direct link visible even when collapsed. Use normal links for navigation and buttons for previews. Avoid three identical cards.

### Compare properties — “Which flat costs less to move into?”

Open on a two-column comparison. Make a real difference visible at a glance. Two places can have the same annual rent and different deposits or service charges. Show the asking price and period, listed upfront costs, key amenities and recorded verification. Include a **Differences only** control. Keep missing charges labelled “Not provided”. Only highlight the lower total when both records have comparable periods and complete costs.

Use the visitor’s current comparison when available. If empty, show a clearly labelled illustrative pair or invite them to pick two real listings. Never write sample IDs to their selection. With one selection, offer **Add another property**. Support up to four in the full tool, with two visible together on narrow screens. **Open comparison** goes to `/compare` using `compareHref` to preserve selections. Let visitors know they can inspect verification evidence, share a comparison or export a report in the full view.

### Mortgage calculator — “What could I pay each month?”

Let visitors change home price and deposit in naira and see the estimated monthly payment update in place. Show the rate and loan term beside the figure with a clear edit path. Reuse the existing calculation, limits and estimate disclaimer. Label example inputs as illustrative. Keep the output still while typing, and explain that a lender determines actual terms.

Offer **Open full calculator** at `/mortgage-calculator`, preserving edited assumptions with the existing shared-loan fragment. From a real sale listing, use `/mortgage-calculator?listingId=<id>` so the server can load its current asking price. Include **Browse homes up to this price** using `/homes?maxPrice=<price>` and **Explore financing options** at `/mortgage-calculator#financing-options`. Keep the calculator usable even when inventory is empty.

### Find an agent — “Who works in this area?”

Pair an area selector with **What do you need help with?** Use real directory services such as Residential Rentals, Property Sales, Land Sales or Property Management. Submit to `/find-agent` with the directory’s `territory` and `service` values. Let an owner find help marketing a vacancy and a buyer find help arranging a viewing. Carry the area from the property search only when it matches a directory option.

Show one relevant public profile when available. Surface service areas, experience, specialisation and actual credential status. Link to `/agents/<id>` for active listings, reviews and enquiries. With no match, offer a wider area or the full directory. Keep **How we check credentials** at `/find-agent#credentials` distinct from property verification. Add **Join as an agent** for visitors who want to offer their services.

Use the existing `/api/public/agents` directory data for the preview. Keep the visitor’s search intact if the full directory requires sign-in. Never show private contact details in the demo.

## 3. Let visitors act on a real listing

**“Find a property. Keep track of what happens next.”** Group the search, a small selection of current listings and relevant tools into one section. Adapt the next action to the chosen market.

| Market | Search and next steps |
| --- | --- |
| **Rent** · `/rentals` | Choose monthly or annual rent. Compare upfront costs, inspect verification, schedule a viewing and track an application. |
| **Buy** · `/homes` | Filter for reviewed title documents. Open a mortgage estimate for a listing, contact an agent or make an offer enquiry. |
| **Short stays** · `/properties/short-let` | Enter dates and guests. Check availability, room options and guest reviews where supplied. Continue to booking or return to a reservation. |
| **Commercial and land** | Link to `/properties/commercial` and `/properties/land`. Show area in m² where supplied, relevant checks and the appropriate agent service. |

Put **Save** and **Compare** directly on each eligible listing. When visitors select a second listing, reveal a compact **Compare 2 properties** action in the section. Keep the count in sync with the tool above. Keep saved properties separate from comparison selections. Link **Saved properties** to `/saved` for signed-in users. Preserve sign-in and return context when a visitor wants to save or message.

Place **What has been checked?** next to the verification label. Give a concise explanation of document review, identity matching, live walkthrough, on-site inspection and final certification. Link to `/verification` and **Browse certified properties** at `/properties?verifiedOnly=true`. Distinguish the checks completed on each listing from the full process.

Preserve location and compatible filters when changing markets. Reuse `PortalDirectory`, `PropertiesSection`, `PortalChoices`, `StaySearch` and the search and listing-link helpers. Use real public inventory and recorded verification only. Handle loading, missing photos, empty results and retry states. Keep Flat 4B and any sample comparison out of live results.

## 4. Make one handoff memorable

**“What happens after you report a leaking tap?”**

Set the tenant’s request beside the estate team’s work queue. Let visitors step through the repair. When the tenant sees **Submitted**, the team sees **New**. Both see **Assigned** and **In progress**. When the team sees **Awaiting verification**, the tenant sees **Awaiting confirmation** and can confirm the work or report what remains unresolved. End the completed example with **Closed**. Keep internal notes private. On mobile, stack the two views with one shared progress control.

This is the signature animation. When the visitor advances, carry the small “Flat 4B” label from the request to its matching work order. Let the row settle into the correct queue. The status changes once, with no confetti or fake live notifications. Give every step a readable static state.

## 5. Sell the features through everyday questions

Use a short, typeset list with one changing product detail beside it. Show enough of each answer without requiring interaction. Each detail should resemble a real record a customer would want to open.

- **“Has everyone signed?”** Show how a landlord invites a tenant to review an agreement, tracks outstanding signatures and gets the final PDF. Offer **Estimate stamp duty** at `/agreements#calculator-title`, **Explore digital agreements** at `/agreements` and **My agreements** at `/agreements/mine` for signed-in users.
- **“What came in this month?”** Show a naira rent entry beside its receipt. Explain how owners follow arrears and how estate teams track service charges. Pair the estate view with **Estimate collection fees** at `/pricing?role=estate_manager#fees`. Keep private ledger details in the appropriate view.
- **“Which meter did I top up?”** Show the unit, a masked meter reference and purchase history. Explain the difference between managing meters across a portfolio and buying electricity for your home.
- **“Is the flat ready for the next guest?”** Show a different shortlet unit, its reservation calendar and a housekeeping task. Explain how hosts manage availability, bookings, guests and earnings between stays.

Use short sentences, Nigerian English and specific actions. Tie plan-dependent features to the relevant pricing page. Avoid invented savings, customer counts, reviews or guarantees.

## 6. Close with a reason to join

**“What do you manage?”** Repeat the four role links with their specific actions and a plan comparison for the chosen role. Explain that invited colleagues can work across authorised organisations with access appropriate to their assignments. Keep platform administration internal.

Give business partnerships their own small section. Invite landlords, property managers, agents, lenders, builders and advertisers to “Partner with us” at `/partners` or “Track a request” at `/partners/track`. A partner request is separate from opening a workspace.

End with a concise help line linking to **How it works** at `/how-it-works#steps` and **Talk to our team** at `/contact-us`. Keep the company story, careers, press and legal pages in the existing footer. Keep workspace support and private records behind their existing account checks.

## Art direction and motion

- Use the existing PropatiBox mark, local Inter, deep green ink, fine rules, emerald actions and generous margins. Use a 1360px maximum container, balanced display type and tabular naira prices. Reserve photography for real property discovery. Keep both themes deliberate.
- On role selection, move the active rule in 180ms. Reveal the new workspace behind a sliding architectural panel over 360ms using `cubic-bezier(.22,1,.36,1)`. Keep the unit label stationary. In the repair story, move the shared label over 280ms. Make transitions interruptible and preserve keyboard focus.
- When switching tools, crossfade only the preview over 160ms. Preserve form values and avoid page jumps. On selection, move the comparison count into view once. Keep prices, form inputs and agent names readable throughout.
- Reference [Motion shared layout](https://motion.dev/docs/react-layout-animations) for the handoff. Use CSS transforms and opacity for small transitions. Respect reduced motion with immediate state changes. Keep scrolling native. Never autoplay the role selector.
- Remove the rotating kicker, image-filled heading and spotlight from this hero. Avoid a giant search-first banner, generic feature tiles, floating dashboards, glass panels, glowing blobs, device mockups, ornamental charts and unearned trust badges.

## Implementation references and acceptance

Keep the work focused on `src/app/(public)/page.tsx`, its `_components`, homepage metadata and translations. Preserve `StitchHeader`, `StitchFooter`, account routing and the canonical URL. Update the title and description to name property management, customer roles and discovery.

Use these as visual and behavioural references for lightweight, read-only examples. Keep protected dashboard code and customer data out of the public page.

| Block | Existing references |
| --- | --- |
| Role selection and plans | `AuthExperience.tsx`, `pricing/Pricing.tsx`, `src/config/plans.json` |
| Listing tools and saved properties | `MarketplacePage.tsx`, `MarketplaceCard.tsx`, `useCompareListings.ts`, `compare-selection.ts`, `comparison-data.ts`, `comparison-grid.tsx` |
| Estimates and financing | `mortgage-calculator/mortgage.ts`, `mortgage-calculator/mortgage-calculator.tsx`, `MortgageFinancingDirectory.tsx`, `stamp-duty-calculator.tsx` |
| Local professionals | `find-agent/page.tsx`, `agent-directory-card.tsx`, `agent-enquiry.tsx`, `src/lib/agents/directory-options.ts` |
| Owner portfolio and tenant records | `LandlordDashboardClient.tsx`, `TenantDashboard.tsx` |
| Viewings and deal stages | `AgentDashboardClient.tsx`, `AgentPipelineClient.tsx` |
| Buildings, teams and repairs | `EstateCommandClient.tsx`, `OrganizationSwitcher.tsx`, `EstateManagerMaintenanceWorkspace.tsx`, `TenantMaintenanceTrackingClient.tsx` |
| Agreement, utilities and hospitality | `SigningInvitations.tsx`, `MeterRegister.tsx`, `TenantElectricity.tsx`, `ShortletsOverviewClient.tsx` |

Keep previews lightweight. Load secondary tool data on demand, share existing helpers and link to the full pages for advanced workflows. Preserve working links if a preview fails. Use `next-intl` for English, Hausa, Igbo and Yorùbá. Test keyboard and touch, visible focus, 44px targets, contrast, reduced motion and 360px through 1440px widths.

Verify four signup and pricing paths, dashboard entry, marketplace search, saved-property sign-in, partner links and calculator anchors. Walk through selecting two properties, editing a mortgage estimate and continuing to the full calculator, then finding an agent by area and service. Check each tool with empty data. Run relevant tests and `npm run build`. Return desktop and mobile captures and a short recording of the role, tool and repair interactions.

Check guest access with Clerk configured and in the local fallback. With Clerk unconfigured and development bypass off, the current middleware can redirect `/find-agent`, agent profiles and `/api/comparison` to sign-in. Handle that state visibly, retain inputs, and report any blocked path. Preserve account checks for private actions.

**Final test** — Can each role recognise a job PropatiBox helps them do? Can a guest compare properties, estimate a mortgage or find an agent directly from the homepage without opening a menu?
