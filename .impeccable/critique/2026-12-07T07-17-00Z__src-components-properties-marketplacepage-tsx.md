---
target: the property marketplace results page shown in the attached screenshot
total_score: 20
p0_count: 0
p1_count: 4
timestamp: 2026-12-07T07-17-00Z
slug: src-components-properties-marketplacepage-tsx
---
# Property marketplace results page critique

## Design health score

| # | Heuristic | Score | Key issue |
|---|---|---:|---|
| 1 | Visibility of System Status | 2/4 | Result count and loading/error states exist, but applied filter values and save confirmation are missing. |
| 2 | Match Between System and Real World | 3/4 | Familiar marketplace language and ₦ pricing; “documentation,” “recommended,” and “shortlet” need clearer definitions. |
| 3 | User Control and Freedom | 2/4 | Clear actions exist, but desktop/mobile filtering uses different commit models and reset is not URL-synchronized. |
| 4 | Consistency and Standards | 2/4 | Green styling is consistent, but terminology, focus treatment, and filter behavior vary. |
| 5 | Error Prevention | 2/4 | Native controls help, but range validation and date/order validation are incomplete. |
| 6 | Recognition Rather Than Recall | 2/4 | Labels are present, but verification is an unexplained icon and active filters show no values. |
| 7 | Flexibility and Efficiency of Use | 2/4 | URL state, sort, save, and category links help; keyboard and comparison accelerators are limited. |
| 8 | Aesthetic and Minimalist Design | 2/4 | Clean foundation, but hero/search duplication, generic imagery, and overlay chrome add noise. |
| 9 | Error Recovery | 2/4 | Error and empty states exist; save failures are silent and retry requires a full reload. |
| 10 | Help and Documentation | 1/4 | Verification help exists in the footer, but not at the decision point where trust matters. |
| **Total** | | **20/40** | **Acceptable, but significant UX work is needed before release confidence.** |

## Anti-patterns verdict

Medium-high AI-slop risk. The page has a sound marketplace structure and Nigerian context, but it still reads like a generic green real-estate template because of the rounded card grid, stock-like images, tiny tracked eyebrow, generic “View details” CTA, and weakly differentiated trust signals.

The most important problem is not visual originality; it is that PropatiBox’s core promise—verified property—is represented by a tiny shield icon rather than useful evidence.

The deterministic detector returned one warning: `border-accent-on-rounded` at `MarketplacePage.tsx:44`. This is a false positive: the matched `border-b-2` is the active category-tab underline, not a side accent on a rounded element. The detector is being confused by the component’s very dense one-line JSX.

Browser evidence found higher-confidence issues: weak placeholder contrast, skipped heading level, missing explicit search label, 36px save targets, a mobile filter dialog without visible focus trapping/restoration/Escape handling, nested `main` landmarks, and active-filter feedback that shows no actual values. Low-signal detector findings such as single-font usage, one purposeful eyebrow, and subtle image hover scale are acceptable in this product context.

## Overall impression

The page has the right skeleton: hero search, category navigation, filters, results, and trust-oriented footer. But the first screen looks less trustworthy than the product intends, and the interaction model is not yet clear enough for a high-stakes property decision. Fix the contrast/header issue first, then make verification and filter state visible and understandable.

## What is working

- The basic information architecture is easy to recognize: search → category → filters → results → footer.
- Category-aware filtering is thoughtful; buy, land, rent, and short-let do not expose exactly the same controls.
- Prices, locations, core attributes, saved state, loading/error/empty states, and verification destinations are all present.

## Priority issues

### [P1] Hero contrast is broken in light mode

The supplied screenshot shows a near-black heading on dark green and dark text on the green Search button. This reads as a rendering failure and damages the first trust impression.

Evidence: `MarketplacePage.tsx:44` relies on inherited `text-white`, while `globals.css:1511` globally remaps `.text-white` to the foreground color in light mode.

Fix: scope the legacy light-mode override, give the hero heading/body/CTA explicit light-on-dark tokens, and test light and dark modes at the actual route.

### [P1] Header/account chrome appears misplaced in the supplied screenshot

The supplied screenshot shows a large blank top area and then logo/account controls floating over the lower results region. The current localhost render instead shows one header at the top, so the reference appears to be an older/different build or a fixed-position/viewport bug.

Fix: verify the header is rendered once, remains at the top, and reserves exactly its real height. Check stacking contexts and the screenshot viewport at desktop and mobile widths.

### [P1] Verification is too weak for PropatiBox’s brand promise

Cards show only a small shield icon with an accessible label. There is no visible “Verified listing” label, scope, date, or explanation of what was checked.

Fix: show a compact `Verified listing` badge, state the verification scope, and provide a nearby “How verification works” tooltip/link. Trust should be evidence-based, not decorative green UI.

### [P1] Search/filter state is ambiguous

The hero search and sidebar Location field overlap conceptually. Desktop filters change locally with no explicit Apply action; mobile uses “Show results.” Active filters show only a heading and “Clear all,” not selected values. `reset()` changes local state without updating the URL, and the search is not a form that clearly supports Enter.

Fix: choose one commit model—live filtering or explicit Apply—and use it everywhere. Show removable chips such as `Lekki`, `₦50m–₦100m`, and `Verified`; keep URL and visible results synchronized; add a real label/autocomplete to search.

### [P2] Cards do not make the next action obvious

Only the small “View details” link is interactive even though the image/title look clickable. Saving has no visible success/failure feedback. The journey stops at discovery instead of pointing toward message, inspection, comparison, or application.

Fix: make the image/title/card body link to details while keeping Save separate; add Compare/Message/Schedule inspection on the detail flow; announce save success/failure; use imagery that accurately represents the property.

### [P2] Accessibility and responsive details need hardening

The browser evidence found weak placeholder contrast, no explicit search label, a missing intermediate heading level before card `h3`s, 36px save targets, nested `main` landmarks, and a mobile filter dialog without clear focus trap, focus restoration, or Escape handling.

Fix: use visible labels or `aria-label`, raise placeholder contrast to WCAG AA, add a results `h2`, make touch targets at least 44×44px, keep one `main`, and harden the mobile sheet keyboard behavior.

## Proposed redesign

1. **Keep a single top header.** Use one public header at about 72px, reserve its height in the layout, and keep the primary CTA as `List property`. Remove any duplicated/floating account chrome.

2. **Make the hero shorter and clearer.** Keep the dark green identity, but use explicit white heading text and pale mint body text. Replace the single ambiguous search field with a labeled location search plus a compact intent control (`Buy`, `Rent`, `Short-let`) and one Search button. Do not repeat the same Location field immediately below.

3. **Turn the results toolbar into the control center.** Use `2 properties for sale`, then show removable active-filter chips, a clear-all action, sort, and optionally a Map toggle. Explain “Recommended” with a tooltip or rename it to a ranking users can understand.

4. **Reduce filter overload.** Keep the first visible group to Location, Budget, Property type, and Verified listings. Put Bedrooms, Bathrooms, Size, and Documentation under a progressive “More filters” disclosure. Use the same Apply behavior on desktop and mobile.

5. **Make trust visible on every card.** Add a labeled `Verified listing` badge with a short scope such as `Ownership documents reviewed`. Keep the badge near title/price, not as an unexplained corner icon.

6. **Make cards comparison-first.** Use accurate property images, a clear price cadence (`₦85m total`, `₦2.4m / year`), location, 2–4 key attributes, `Compare`, `Save`, and a strong `View property` action. Make the image/title clickable.

7. **Improve mobile behavior.** Use a sticky bottom bar with `Filters` and the result count, keep the filter sheet within thumb reach, preserve state on interruption, and ensure focus management/Escape support. Do not let a header or cookie banner obscure cards.

8. **Move trust education closer to the decision.** Add a small inline link beside the results count or verification filter; keep the fuller explanation in the footer and verification page.

## Persona red flags

### Jordan — confused first-timer

The black-on-green heading and CTA look broken; the shield icon does not explain “verified”; “Recommended” is unexplained; and two location inputs make the search model unclear.

### Sam — accessibility-dependent user

Search relies on placeholder text, the active category is not clearly exposed programmatically, verification meaning is conveyed visually, touch targets are small, and the mobile dialog needs focus management.

### Casey — distracted mobile user

The hero consumes too much vertical space, filter state can drift from the URL, the filter drawer is long, and the supplied screenshot’s misplaced account controls would obstruct content on a small screen.

## Minor observations

- Use “2 properties for sale” instead of “2 buy properties.”
- Standardize “Short-let” vs “Shortlet.”
- Make price input units explicit: ₦, total, monthly, annual, or per night.
- Raise faint placeholder and muted-text contrast.
- Show active filter values, not only the phrase “Active filters.”
- Avoid relying on a generic sunset field image for a “Prime Beachfront Land” listing.
- The footer is well organized, but trust education arrives too late to support comparison.

## Questions to consider

- If verification is the marketplace moat, why is it the smallest and least explained element on every card?
- What is the intended next action after discovery: message, inspect, compare, apply, or transact?
- Should “Recommended” be explainable to users, or should it be replaced with a concrete sort label?
- Can the initial filter set be reduced to location, budget, property type, and verified status, with the rest progressively disclosed?
