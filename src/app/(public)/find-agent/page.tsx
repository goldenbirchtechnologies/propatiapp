import type { Metadata } from "next";
import type { AgentLicenseBoard } from "@prisma/client";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  MapPin,
  Search,
  ShieldCheck,
  UserRoundCheck,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DIRECTORY_CLASSIFICATIONS,
  DIRECTORY_CREDENTIAL_OPTIONS,
  DIRECTORY_EXPERIENCE_RANGES,
  DIRECTORY_RATING_OPTIONS,
  DIRECTORY_SERVICE_OPTIONS,
  DIRECTORY_SORT_OPTIONS,
  DIRECTORY_SPECIALIZATION_OPTIONS,
  type DirectoryClassification,
  type DirectoryExperienceRange,
  type DirectoryRatingFilter,
  type DirectorySort,
} from "@/lib/agents/directory-options";
import {
  AGENT_BOARDS,
  DEFAULT_LIMIT,
  getAgentDirectoryFacets,
  listPublicAgents,
  type AgentDirectoryFacets,
  type AgentDirectoryQuery,
  type PublicAgent,
} from "@/lib/agents/public-directory";
import { AgentDirectoryCard } from "./_components/agent-directory-card";
import {
  DirectoryFilterDialog,
  DirectoryFilterPanel,
  DirectorySort as DirectorySortControl,
} from "./_components/directory-filters";
import { FaqAccordion, type Faq } from "./_components/faq-accordion";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Verified agents | PropatiBox",
  description:
    "Discover real estate professionals whose approved professional credentials have been reviewed and recorded by PropatiBox.",
};

const FAQS: Faq[] = [
  {
    q: "What does it mean to be a verified agent?",
    a: "A listed agent has an active, platform-approved account and at least one professional credential recorded by PropatiBox with an approved status. The credential must also be unexpired. The badge does not independently guarantee every statement in an agent profile.",
  },
  {
    q: "How are professional credentials verified?",
    a: "Agents submit a credential record through their workspace. The PropatiBox review team checks the submitted record and changes its status only after review. The public directory reads the approved record, issuing body and last review date from that stored verification.",
  },
  {
    q: "Which professional authorities are recognized?",
    a: "The directory currently supports LASRERA, ESVARBON, NIESV and EAR credential records. The issuing body saved with the approved credential is shown on the agent profile.",
  },
  {
    q: "How can I confirm an agent verification status?",
    a: "Open the agent profile and review the professional credential section. It shows the credential board, issuing body, registration reference when available, last review date and recorded validity date.",
  },
  {
    q: "How often are credentials reviewed?",
    a: "Every listed credential must have an approved status and be unexpired. PropatiBox displays the last review date where it is recorded. The directory does not promise a fixed re-check interval for every credential type.",
  },
  {
    q: "What happens when an agent's credentials expire?",
    a: "An expired credential is not treated as active. The agent loses the verified badge. If there is no other approved and unexpired professional credential, the profile is shown as not verified.",
  },
  {
    q: "Where do agent ratings and reviews come from?",
    a: "Ratings come from reviews whose status is verified. Reviews without verification are excluded, and an agent with no verified reviews is shown as having no reviews yet.",
  },
  {
    q: "Are all listed agents attached to agencies?",
    a: "No. The directory separates individual agents, independent brokers, agencies and agency representatives using the professional profile supplied by each agent.",
  },
  {
    q: "How can I report an agent?",
    a: "Use the report option on the agent profile or contact PropatiBox with the agent name and the information you believe is incorrect. Our team can review the credential record without exposing private identity documents.",
  },
  {
    q: "How can an agent join the directory?",
    a: "Create an agent account, complete the professional profile and submit your credential details. An approved agent account may be listed while credential review is pending. The verified badge appears only after a professional credential is approved.",
  },
];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function isBoard(value: string | undefined): value is AgentLicenseBoard {
  return Boolean(value && (AGENT_BOARDS as readonly string[]).includes(value));
}

function isClassification(
  value: string | undefined,
): value is DirectoryClassification {
  return Boolean(
    value && DIRECTORY_CLASSIFICATIONS.some((option) => option.value === value),
  );
}

function isExperience(
  value: string | undefined,
): value is DirectoryExperienceRange {
  return Boolean(
    value &&
    DIRECTORY_EXPERIENCE_RANGES.some((option) => option.value === value),
  );
}

function isRating(value: string | undefined): value is DirectoryRatingFilter {
  return Boolean(
    value && DIRECTORY_RATING_OPTIONS.some((option) => option.value === value),
  );
}

function isSort(value: string | undefined): value is DirectorySort {
  return Boolean(
    value && DIRECTORY_SORT_OPTIONS.some((option) => option.value === value),
  );
}

function isService(
  value: string | undefined,
): value is (typeof DIRECTORY_SERVICE_OPTIONS)[number] {
  return Boolean(
    value && (DIRECTORY_SERVICE_OPTIONS as readonly string[]).includes(value),
  );
}

function isSpecialization(
  value: string | undefined,
): value is (typeof DIRECTORY_SPECIALIZATION_OPTIONS)[number] {
  return Boolean(
    value &&
    (DIRECTORY_SPECIALIZATION_OPTIONS as readonly string[]).includes(value),
  );
}

function emptyFacets(): AgentDirectoryFacets {
  return {
    listedAgents: 0,
    credentialRecords: 0,
    boards: AGENT_BOARDS.map((value) => ({ value, count: 0 })),
    territories: [],
    states: [],
    cities: [],
    classifications: DIRECTORY_CLASSIFICATIONS.map((option) => ({
      value: option.value,
      count: 0,
    })),
    experience: DIRECTORY_EXPERIENCE_RANGES.map((option) => ({
      value: option.value,
      count: 0,
    })),
    specializations: [],
    services: [],
    suggestions: [],
  };
}

function hrefWith(
  current: Record<string, string | undefined>,
  patch: Record<string, string | undefined> = {},
  remove?: string,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(current)) {
    if (key !== remove && value) params.set(key, value);
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const query = params.toString();
  return query ? `/find-agent?${query}` : "/find-agent";
}

function credentialName(board: AgentLicenseBoard): string {
  return (
    DIRECTORY_CREDENTIAL_OPTIONS.find((option) => option.value === board)
      ?.label ?? board
  );
}

function activeFilterLabels(
  current: Record<string, string | undefined>,
  facets: AgentDirectoryFacets,
): Array<{ key: string; label: string }> {
  const credential = current.board
    ? credentialName(current.board as AgentLicenseBoard)
    : undefined;
  const classification = DIRECTORY_CLASSIFICATIONS.find(
    (option) => option.value === current.classification,
  )?.label;
  const experience = DIRECTORY_EXPERIENCE_RANGES.find(
    (option) => option.value === current.experience,
  )?.label;
  const rating = DIRECTORY_RATING_OPTIONS.find(
    (option) => option.value === current.rating,
  )?.label;
  const locationFacet = facets.territories.find(
    (entry) => entry.value === current.territory,
  );

  return [
    current.q ? { key: "q", label: `Search: ${current.q}` } : null,
    current.territory
      ? {
          key: "territory",
          label: `Location: ${locationFacet?.value ?? current.territory}`,
        }
      : null,
    credential ? { key: "board", label: `Credential: ${credential}` } : null,
    classification
      ? { key: "classification", label: `Agent type: ${classification}` }
      : null,
    experience
      ? { key: "experience", label: `Experience: ${experience}` }
      : null,
    current.specialization
      ? {
          key: "specialization",
          label: `Specialisation: ${current.specialization}`,
        }
      : null,
    current.service
      ? { key: "service", label: `Service: ${current.service}` }
      : null,
    rating ? { key: "rating", label: `Reviews: ${rating}` } : null,
  ].filter((entry): entry is { key: string; label: string } => Boolean(entry));
}

function directoryCountText(total: number): string {
  if (total === 1) return "1 matching agent profile";
  return `${total.toLocaleString("en-NG")} matching agent profiles`;
}

export default async function FindAgentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const q = first(params.q);
  const territory = first(params.territory);
  const rawBoard = first(params.board);
  const rawClassification = first(params.classification);
  const rawExperience = first(params.experience);
  const rawSpecialization = first(params.specialization);
  const rawService = first(params.service);
  const rawRating = first(params.rating);
  const rawSort = first(params.sort);
  const requestedPage = Number(first(params.page) ?? 1);
  const page =
    Number.isFinite(requestedPage) && requestedPage > 0
      ? Math.floor(requestedPage)
      : 1;

  const board = isBoard(rawBoard) ? rawBoard : undefined;
  const classification = isClassification(rawClassification)
    ? rawClassification
    : undefined;
  const experience = isExperience(rawExperience) ? rawExperience : undefined;
  const specialization = isSpecialization(rawSpecialization)
    ? rawSpecialization
    : undefined;
  const service = isService(rawService) ? rawService : undefined;
  const rating = isRating(rawRating) ? rawRating : undefined;
  const sort = isSort(rawSort) ? rawSort : "experience";

  const query: AgentDirectoryQuery = {
    q,
    territory,
    board,
    classification,
    experience,
    specialization,
    service,
    rating,
    sort,
    page,
  };
  const current: Record<string, string | undefined> = {
    q,
    territory,
    board,
    classification,
    experience,
    specialization,
    service,
    rating,
    sort,
    page: page > 1 ? String(page) : undefined,
  };

  let agents: PublicAgent[] = [];
  let total = 0;
  let limit = DEFAULT_LIMIT;
  let facets = emptyFacets();
  let unavailable = false;

  try {
    const [result, facetResult] = await Promise.all([
      listPublicAgents(query),
      getAgentDirectoryFacets(),
    ]);
    agents = result.data;
    total = result.total;
    limit = result.limit;
    facets = facetResult;
  } catch (error) {
    unavailable = true;
    console.error(
      "[find-agent] directory unavailable:",
      error instanceof Error ? error.message : "unknown error",
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const activeFilters = activeFilterLabels(current, facets);
  const hasFilters = activeFilters.length > 0;

  return (
    <div className="bg-background">
      <section className="border-b border-border bg-muted/20">
        <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 md:py-14 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-end">
            <div>
              <p className="text-sm font-semibold text-primary">
                Verified Agent Directory
              </p>
              <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-[1.06] tracking-[-0.035em] text-foreground sm:text-5xl">
                A great agent makes{" "}
                <span className="text-primary">all the difference.</span>
              </h1>
              <p className="mt-4 max-w-[62ch] text-base leading-7 text-muted-foreground sm:text-lg">
                Find professional profiles, compare recorded experience,
                services and locations, and see which credentials PropatiBox has
                reviewed.
              </p>
            </div>

            <div className="rounded-[var(--radius-card)] border border-primary/15 bg-primary/[0.045] p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <ShieldCheck className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {unavailable
                      ? "Verification records unavailable"
                      : `${facets.listedAgents.toLocaleString("en-NG")} active agent profiles`}
                  </p>
                  {!unavailable ? (
                    <p className="mt-0.5 text-xs font-medium text-primary">
                      {facets.credentialRecords.toLocaleString("en-NG")} approved
                      credential records
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Counts come from approved, unexpired credential records.
                    They are not a guarantee of every profile statement.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <form
            action="/find-agent"
            method="get"
            className="mt-7 rounded-[var(--radius-card)] border border-border bg-card p-2 shadow-sm sm:grid sm:grid-cols-[minmax(0,1fr)_16rem_auto] sm:items-end sm:gap-2"
          >
            {board ? <input type="hidden" name="board" value={board} /> : null}
            {classification ? (
              <input
                type="hidden"
                name="classification"
                value={classification}
              />
            ) : null}
            {experience ? (
              <input type="hidden" name="experience" value={experience} />
            ) : null}
            {specialization ? (
              <input
                type="hidden"
                name="specialization"
                value={specialization}
              />
            ) : null}
            {service ? (
              <input type="hidden" name="service" value={service} />
            ) : null}
            {rating ? (
              <input type="hidden" name="rating" value={rating} />
            ) : null}
            <input type="hidden" name="sort" value={sort} />

            <div className="min-w-0 px-2 py-2 sm:px-3 sm:py-1">
              <label
                htmlFor="agent-search"
                className="text-xs font-medium text-muted-foreground"
              >
                Search agent, agency or service
              </label>
              <div className="mt-1 flex min-w-0 items-center gap-2">
                <Search
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <input
                  id="agent-search"
                  name="q"
                  type="search"
                  list="agent-search-suggestions"
                  defaultValue={q ?? ""}
                  placeholder="e.g. Lekki rentals or a brokerage name"
                  className="h-9 w-full min-w-0 border-0 bg-transparent p-0 text-base text-foreground outline-none placeholder:text-muted-foreground focus:ring-0 md:text-sm"
                />
                <datalist id="agent-search-suggestions">
                  {facets.suggestions.slice(0, 80).map((suggestion) => (
                    <option key={suggestion} value={suggestion} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="min-w-0 border-t border-border px-2 py-2 sm:border-l sm:border-t-0 sm:px-3 sm:py-1">
              <label
                htmlFor="agent-search-location"
                className="text-xs font-medium text-muted-foreground"
              >
                Location
              </label>
              <select
                id="agent-search-location"
                name="territory"
                defaultValue={territory ?? ""}
                className="mt-1 h-9 w-full rounded-[var(--radius-btn)] border-0 bg-transparent px-0 text-sm text-foreground focus:outline-none focus:ring-0"
              >
                <option value="">All states and cities</option>
                {facets.states.length > 0 ? (
                  <optgroup label="States">
                    {facets.states.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.value} ({entry.count})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {facets.cities.length > 0 ? (
                  <optgroup label="Cities and neighbourhoods">
                    {facets.cities.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.value} ({entry.count})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </div>

            <Button
              type="submit"
              className="mt-2 h-11 w-full px-6 sm:mt-0 sm:w-auto"
            >
              Search agents
            </Button>
          </form>
        </div>
      </section>

      <section id="directory" className="scroll-mt-24 py-10 md:py-14">
        <div className="mx-auto grid max-w-[1360px] gap-8 px-4 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:px-8">
          <DirectoryFilterPanel current={current} facets={facets} />

          <div className="min-w-0">
            <div className="flex flex-col gap-5 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
                  Explore agent profiles
                </h2>
                <p className="mt-2 max-w-[65ch] text-sm leading-6 text-muted-foreground">
                  {unavailable
                    ? "The directory could not be loaded. Try again in a moment."
                    : total === 0
                      ? "No listed agent matches the current search."
                      : directoryCountText(total)}
                  {hasFilters && !unavailable
                    ? " Filters are shown below so you can adjust the result set."
                    : " Each card shows the credential status currently recorded for that agent."}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <DirectoryFilterDialog current={current} facets={facets} />
                <DirectorySortControl value={sort} params={current} />
              </div>
            </div>

            {activeFilters.length > 0 ? (
              <div
                className="mt-5 flex flex-wrap items-center gap-2"
                aria-label="Active filters"
              >
                {activeFilters.map((filter) => (
                  <Link
                    key={filter.key}
                    href={hrefWith(current, {}, filter.key)}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    {filter.label}
                    <X className="size-3.5 text-muted-foreground" aria-hidden />
                    <span className="sr-only">Remove filter</span>
                  </Link>
                ))}
                <Link
                  href="/find-agent"
                  className="inline-flex min-h-8 items-center px-2 text-xs font-semibold text-primary hover:underline"
                >
                  Clear all filters
                </Link>
              </div>
            ) : null}

            {unavailable ? (
              <div className="mt-8 rounded-[var(--radius-card)] border border-dashed border-border bg-card px-6 py-14 text-center">
                <Users
                  className="mx-auto size-8 text-muted-foreground"
                  aria-hidden
                />
                <h2 className="mt-4 text-xl font-semibold text-foreground">
                  We could not load the directory
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                  Something went wrong on our side. Try refreshing this page, or
                  contact us if the problem continues.
                </p>
                <Button asChild variant="outline" className="mt-5">
                  <Link href="/contact-us">Contact support</Link>
                </Button>
              </div>
            ) : agents.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-2">
                {agents.map((agent) => (
                  <AgentDirectoryCard key={agent.id} agent={agent} />
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-[var(--radius-card)] border border-dashed border-border bg-card px-6 py-14 text-center">
                <Search
                  className="mx-auto size-8 text-muted-foreground"
                  aria-hidden
                />
                <h2 className="mt-4 text-xl font-semibold text-foreground">
                  No agents match these filters
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                  Try a different credential, location or service. You can also
                  clear the filters to see everyone who is currently listed.
                </p>
                <Button asChild variant="outline" className="mt-5">
                  <Link href="/find-agent">Clear all filters</Link>
                </Button>
              </div>
            )}

            {!unavailable && totalPages > 1 ? (
              <nav
                aria-label="Agent directory pagination"
                className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-5"
              >
                <Button
                  asChild
                  variant="outline"
                  className={page <= 1 ? "pointer-events-none opacity-50" : ""}
                >
                  <Link
                    href={hrefWith(current, {
                      page: page > 2 ? String(page - 1) : undefined,
                    })}
                  >
                    Previous
                  </Link>
                </Button>
                <p className="text-sm text-muted-foreground">
                  Page {page} of {totalPages}
                </p>
                <Button
                  asChild
                  variant="outline"
                  className={
                    page >= totalPages ? "pointer-events-none opacity-50" : ""
                  }
                >
                  <Link href={hrefWith(current, { page: String(page + 1) })}>
                    Next
                  </Link>
                </Button>
              </nav>
            ) : null}
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-muted/20 py-12 md:py-16">
        <div className="mx-auto grid max-w-[1360px] gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="text-sm font-semibold text-primary">
              Professional credential review
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-foreground">
              How we vet the network
            </h2>
            <p className="mt-3 max-w-[55ch] text-base leading-7 text-muted-foreground">
              The directory only lists what we can evidence. Approval of an
              account and verification of a professional credential are separate
              checks.
            </p>
            <div className="mt-6 rounded-[var(--radius-card)] border border-border bg-card p-5">
              <div className="flex items-start gap-3">
                <BadgeCheck
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden
                />
                <div>
                  <p className="font-semibold text-foreground">
                    What the verified badge means
                  </p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    At least one professional credential has an approved status,
                    has not expired, and is attached to an active agent account.
                    Review the profile to see the exact board and date.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="divide-y divide-border border-y border-border">
            {[
              {
                icon: FileCheck2,
                title: "Credential submitted",
                text: "The agent records the board, credential type, issuing body and registration reference in the agent workspace.",
              },
              {
                icon: ShieldCheck,
                title: "Platform review completed",
                text: "The credential appears publicly only when its stored review status is approved.",
              },
              {
                icon: CalendarClock,
                title: "Validity is checked",
                text: "The directory excludes credentials whose recorded validity end date has passed.",
              },
              {
                icon: UserRoundCheck,
                title: "Reviews are separate",
                text: "Only reviews with a verified status contribute to an agent rating. Missing reviews stay neutral.",
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="grid gap-3 py-5 sm:grid-cols-[2.25rem_1fr]"
                >
                  <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {step.title}
                    </h3>
                    <p className="mt-1 max-w-[64ch] text-sm leading-6 text-muted-foreground">
                      {step.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="grid rounded-[var(--radius-card)] border border-border bg-card sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                "Professional credential",
                "Shown when an approved record exists and remains unexpired.",
              ],
              [
                "Platform account approval",
                "Confirms the agent account can operate on PropatiBox.",
              ],
              [
                "Identity verification",
                "A separate platform process; it is not implied by a credential badge.",
              ],
              [
                "Agency or business verification",
                "Affiliation data may be supplied, but the credential badge does not certify the agency.",
              ],
            ].map(([title, text], index) => (
              <div
                key={title}
                className={`p-5 ${index > 0 ? "border-t border-border sm:border-t-0" : ""} ${
                  index % 2 === 1 ? "sm:border-l" : ""
                } ${index > 1 ? "sm:border-t" : ""} ${index === 2 ? "lg:border-l-0 lg:border-t-0" : ""} ${
                  index === 3 ? "lg:border-l" : ""
                }`}
              >
                <p className="text-sm font-semibold text-foreground">{title}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {text}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            See something incorrect?{" "}
            <Link
              href="/contact-us"
              className="font-semibold text-primary hover:underline"
            >
              Report the information for review
            </Link>
            .
          </p>
        </div>
      </section>

      {facets.states.length > 0 || facets.cities.length > 0 ? (
        <section className="border-t border-border py-12 md:py-16">
          <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-[65ch]">
              <h2 className="text-3xl font-semibold tracking-[-0.03em] text-foreground">
                Browse agents by location
              </h2>
              <p className="mt-3 text-base leading-7 text-muted-foreground">
                States and local areas are listed separately. Counts reflect the
                active agent profiles currently operating in each place.
              </p>
            </div>

            <div className="mt-8 grid gap-10 lg:grid-cols-2">
              <div>
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h3 className="text-lg font-semibold text-foreground">
                    States
                  </h3>
                  <span className="text-sm text-muted-foreground">
                    Geographical level: state
                  </span>
                </div>
                {facets.states.length > 0 ? (
                  <ul className="divide-y divide-border">
                    {facets.states.map((state) => (
                      <li key={state.value}>
                        <Link
                          href={`/find-agent?territory=${encodeURIComponent(state.value)}`}
                          className="group flex min-h-14 items-center justify-between gap-4 py-3 text-foreground hover:text-primary"
                        >
                          <span className="flex items-center gap-2.5">
                            <MapPin
                              className="size-4 text-muted-foreground"
                              aria-hidden
                            />
                            <span className="font-medium">{state.value}</span>
                          </span>
                          <span className="flex items-center gap-3 text-sm text-muted-foreground">
                            {state.count}{" "}
                            {state.count === 1 ? "agent" : "agents"}
                            <ArrowRight
                              className="size-4 transition-transform group-hover:translate-x-0.5"
                              aria-hidden
                            />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-8 text-sm text-muted-foreground">
                    No verified agents have listed a state yet.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h3 className="text-lg font-semibold text-foreground">
                    Cities and neighbourhoods
                  </h3>
                  <span className="text-sm text-muted-foreground">
                    Local service areas
                  </span>
                </div>
                {facets.cities.length > 0 ? (
                  <ul className="divide-y divide-border">
                    {facets.cities.map((city) => (
                      <li key={city.value}>
                        <Link
                          href={`/find-agent?territory=${encodeURIComponent(city.value)}`}
                          className="group flex min-h-14 items-center justify-between gap-4 py-3 text-foreground hover:text-primary"
                        >
                          <span className="flex items-center gap-2.5">
                            <MapPin
                              className="size-4 text-muted-foreground"
                              aria-hidden
                            />
                            <span className="font-medium">{city.value}</span>
                          </span>
                          <span className="flex items-center gap-3 text-sm text-muted-foreground">
                            {city.count} {city.count === 1 ? "agent" : "agents"}
                            <ArrowRight
                              className="size-4 transition-transform group-hover:translate-x-0.5"
                              aria-hidden
                            />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-8 text-sm text-muted-foreground">
                    No verified agents have listed a city or neighbourhood yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="border-t border-border bg-muted/20 py-12 md:py-16">
        <div className="mx-auto grid max-w-[1360px] gap-8 px-4 sm:px-6 lg:grid-cols-[0.72fr_1.28fr] lg:px-8">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-foreground">
              Questions about verification
            </h2>
            <p className="mt-3 max-w-[48ch] text-base leading-7 text-muted-foreground">
              The answers below describe the records and review states this
              directory can currently evidence.
            </p>
          </div>
          <FaqAccordion faqs={FAQS} />
        </div>
      </section>

      <section className="border-t border-border py-12 md:py-16">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 rounded-[var(--radius-card)] border border-primary/20 bg-primary/[0.045] p-6 md:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <p className="text-sm font-semibold text-primary">
                Join the directory
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-foreground">
                Are you a real estate professional?
              </h2>
              <p className="mt-3 max-w-[65ch] text-base leading-7 text-muted-foreground">
                Join our verified agent directory and help prospective clients
                discover your professional services.
              </p>
              <div className="mt-5 grid gap-2 text-sm text-foreground sm:grid-cols-2">
                {[
                  "Open to individual agents, brokers, agencies and agency representatives",
                  "Professional profile, service areas and credential details required",
                  "Only approved, unexpired credentials receive the verified badge",
                  "Approved profiles can receive enquiries and display active listings",
                ].map((item) => (
                  <p key={item} className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden
                    />
                    <span>{item}</span>
                  </p>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
              <Button asChild className="h-11 px-5">
                <Link href="/sign-up?role=agent">
                  Apply to join the directory
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-11 px-5">
                <Link href="/verification">Learn about verification</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
