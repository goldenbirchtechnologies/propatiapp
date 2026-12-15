import { getTranslations, getLocale } from 'next-intl/server';
import type { Metadata } from "next";
import type { AgentLicenseBoard } from "@prisma/client";
import Link from "next/link";
import { ArrowRight, BadgeCheck, MapPin, Search, Users, X } from "lucide-react";
import e from "../_components/editorial.module.css";
import s from "./directory.module.css";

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
  DirectorySort as DirectorySortControl,
} from "./_components/directory-filters";
import { FaqAccordion, type Faq } from "./_components/faq-accordion";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const copyText = await getTranslations();
  return {
    title: copyText('discovery.findARealEstateAgent'),
    alternates: { canonical: "/find-agent" },
    description:
      copyText('discovery.compareRealEstateAgentsInNigeriaByLocationServices'),
  };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function isBoard(value: string | undefined): value is AgentLicenseBoard {
  return Boolean(value && (AGENT_BOARDS as readonly string[]).includes(value));
}

function isClassification(value: string | undefined): value is DirectoryClassification {
  return Boolean(value && DIRECTORY_CLASSIFICATIONS.some((option) => option.value === value));
}

function isExperience(value: string | undefined): value is DirectoryExperienceRange {
  return Boolean(value && DIRECTORY_EXPERIENCE_RANGES.some((option) => option.value === value));
}

function isRating(value: string | undefined): value is DirectoryRatingFilter {
  return Boolean(value && DIRECTORY_RATING_OPTIONS.some((option) => option.value === value));
}

function isSort(value: string | undefined): value is DirectorySort {
  return Boolean(value && DIRECTORY_SORT_OPTIONS.some((option) => option.value === value));
}

function isService(value: string | undefined): value is (typeof DIRECTORY_SERVICE_OPTIONS)[number] {
  return Boolean(value && (DIRECTORY_SERVICE_OPTIONS as readonly string[]).includes(value));
}

function isSpecialization(
  value: string | undefined
): value is (typeof DIRECTORY_SPECIALIZATION_OPTIONS)[number] {
  return Boolean(value && (DIRECTORY_SPECIALIZATION_OPTIONS as readonly string[]).includes(value));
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
  remove?: string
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
  return DIRECTORY_CREDENTIAL_OPTIONS.find((option) => option.value === board)?.label ?? board;
}

function activeFilterLabels(
  current: Record<string, string | undefined>,
  facets: AgentDirectoryFacets,
  copyText: Awaited<ReturnType<typeof getTranslations<never>>>
): Array<{ key: string; label: string }> {
  const credential = current.board ? credentialName(current.board as AgentLicenseBoard) : undefined;
  const classification = DIRECTORY_CLASSIFICATIONS.find(
    (option) => option.value === current.classification
  )?.label;
  const experience = DIRECTORY_EXPERIENCE_RANGES.find(
    (option) => option.value === current.experience
  )?.label;
  const rating = DIRECTORY_RATING_OPTIONS.find((option) => option.value === current.rating)?.label;
  const locationFacet = facets.territories.find((entry) => entry.value === current.territory);

  return [
    current.q ? { key: "q", label: copyText('propertyTools.search', { value: current.q }) } : null,
    current.territory
      ? {
          key: "territory",
          label: copyText('propertyTools.location', { value: locationFacet?.value ?? current.territory }),
        }
      : null,
    credential ? { key: "board", label: copyText('propertyTools.credential', { value: credential }) } : null,
    classification ? { key: "classification", label: copyText('propertyTools.agentType', { value: classification }) } : null,
    experience ? { key: "experience", label: copyText('propertyTools.experience', { value: experience }) } : null,
    current.specialization
      ? {
          key: "specialization",
          label: copyText('propertyTools.specialisation', { value: current.specialization }),
        }
      : null,
    current.service ? { key: "service", label: copyText('propertyTools.serviceFilter', { value: current.service }) } : null,
    rating ? { key: "rating", label: copyText('propertyTools.reviews', { value: rating }) } : null,
  ].filter((entry): entry is { key: string; label: string } => Boolean(entry));
}

export default async function FindAgentPage({ searchParams }: { searchParams: SearchParams }) {
  const copyText = await getTranslations();
  const FAQS: Faq[] = [
    {
      q: "What does it mean to be a verified agent?",
      a: "The verified badge means the agent has an active account and at least one approved, unexpired professional credential. Other agents can have a public profile without a verified badge.",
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
      a: "An expired credential is not treated as active. The badge stays visible only if another approved credential remains valid.",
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

  const regionTag = await getLocale() + '-NG';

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
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? Math.floor(requestedPage) : 1;

  const board = isBoard(rawBoard) ? rawBoard : undefined;
  const classification = isClassification(rawClassification) ? rawClassification : undefined;
  const experience = isExperience(rawExperience) ? rawExperience : undefined;
  const specialization = isSpecialization(rawSpecialization) ? rawSpecialization : undefined;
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
      error instanceof Error ? error.message : "unknown error"
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const activeFilters = activeFilterLabels(current, facets, copyText);

  return (
    <div className={e.page}>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className={s.copy}>
            <p className={e.kicker}>{copyText('workspace.agentDirectory')}</p>
            <h1>
              {copyText('discovery.findA')} <em>{copyText('discovery.localAgent')}</em>
            </h1>
            <p className={e.intro}>
              {copyText('discovery.compareServicesExperienceAndCredentialsToFindSomeoneWho')}
            </p>
            <a className={e.link} href="#credentials">
              <BadgeCheck size={18} />
              {copyText('discovery.howWeVerifyCredentials')} <ArrowRight size={16} />
            </a>
          </div>
        </div>
        <div className={`${e.scene} ${s.scene}`} aria-hidden />
      </section>
      <div className={e.wrap}>
        <form
          action="/find-agent#directory"
          method="get"
          role="search"
          className={s.search}
          key={JSON.stringify(current)}
        >
          {Object.entries(current).map(([key, value]) =>
            value && !["q", "territory", "page"].includes(key) ? (
              <input type="hidden" key={key} name={key} value={value} />
            ) : null
          )}
          <label>
            <Search size={21} />
            <span>
              {copyText('discovery.agentAgencyOrService')}
              <input
                id="agent-search"
                name="q"
                type="search"
                list="agent-search-suggestions"
                defaultValue={q ?? ""}
                placeholder={copyText('discovery.searchByNameOrService')}
              />
            </span>
            <datalist id="agent-search-suggestions">
              {facets.suggestions.slice(0, 80).map((suggestion) => (
                <option key={suggestion} value={suggestion} />
              ))}
            </datalist>
          </label>
          <label>
            <MapPin size={21} />
            <span>
              {copyText('common.location')}
              <select id="agent-search-location" name="territory" defaultValue={territory ?? ""}>
                <option value="">{copyText('discovery.allStatesAndCities')}</option>
                {facets.states.length > 0 ? (
                  <optgroup label={copyText('discovery.states')}>
                    {facets.states.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.value} ({entry.count})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {facets.cities.length > 0 ? (
                  <optgroup label={copyText('discovery.citiesAndNeighbourhoods')}>
                    {facets.cities.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.value} ({entry.count})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </span>
          </label>
          <button type="submit" className={e.button}>
            {copyText('discovery.searchAgents')} <ArrowRight size={17} />
          </button>
        </form>
      </div>
      <section id="directory" className={`${e.wrap} ${s.results}`}>
        <div className={s.toolbar}>
          <h2>
            {unavailable
              ? copyText('workspace.agentDirectory')
              : activeFilters.length
                ? copyText('discovery.searchResults')
                : copyText('discovery.allAgents')}
            {!unavailable && <sup>{total.toLocaleString(regionTag)}</sup>}
          </h2>
          <div className={s.controls}>
            <DirectoryFilterDialog current={current} facets={facets} />
            <DirectorySortControl key={sort} value={sort} params={current} />
          </div>
        </div>
        {activeFilters.length > 0 ? (
          <div className="mt-5 flex flex-wrap items-center gap-2" aria-label={copyText('discovery.activeFilters')}>
            {activeFilters.map((filter) => (
              <Link
                key={filter.key}
                href={hrefWith(current, {}, filter.key)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {filter.label}
                <X className="size-3.5 text-muted-foreground" aria-hidden />
                <span className="sr-only">{copyText('discovery.removeFilter')}</span>
              </Link>
            ))}
            <Link
              href="/find-agent"
              className="inline-flex min-h-8 items-center px-2 text-xs font-semibold text-primary hover:underline"
            >
              {copyText('discovery.clearAllFilters')}
            </Link>
          </div>
        ) : null}

        {unavailable ? (
          <div className="mt-8 rounded-[var(--radius-card)] border border-dashed border-border bg-card px-6 py-14 text-center">
            <Users className="mx-auto size-8 text-muted-foreground" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold text-foreground">
              {copyText('discovery.weCouldNotLoadTheDirectory')}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              {copyText('discovery.somethingWentWrongOnOurSideTryRefreshingThis')}
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link href="/contact-us">{copyText('common.contactSupport')}</Link>
            </Button>
          </div>
        ) : agents.length > 0 ? (
          <div className={s.cards}>
            {agents.map((agent) => (
              <AgentDirectoryCard key={agent.id} agent={agent} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-[var(--radius-card)] border border-dashed border-border bg-card px-6 py-14 text-center">
            <Search className="mx-auto size-8 text-muted-foreground" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold text-foreground">
              {copyText('discovery.noAgentsMatchTheseFilters')}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              {copyText('discovery.tryADifferentCredentialLocationOrServiceYouCan')}
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link href="/find-agent">{copyText('discovery.clearAllFilters')}</Link>
            </Button>
          </div>
        )}

        {!unavailable && totalPages > 1 ? (
          <nav
            aria-label={copyText('discovery.agentDirectoryPagination')}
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
                {copyText('common.previous')}
              </Link>
            </Button>
            <p className="text-sm text-muted-foreground">
              {copyText('common.pageNumber', { page, total: totalPages })}
            </p>
            <Button
              asChild
              variant="outline"
              className={page >= totalPages ? "pointer-events-none opacity-50" : ""}
            >
              <Link href={hrefWith(current, { page: String(page + 1) })}>{copyText('common.next')}</Link>
            </Button>
          </nav>
        ) : null}
      </section>
      {(facets.states.length > 0 || facets.cities.length > 0) && (
        <section className={s.places}>
          <div className={`${e.wrap} ${s.locations}`}>
            <div>
              <p className={e.kicker}>{copyText('discovery.serviceAreas')}</p>
              <h2>{copyText('discovery.browseByLocation')}</h2>
            </div>
            {[
              { title: copyText('discovery.states'), areas: facets.states },
              { title: copyText('discovery.citiesAndNeighbourhoods'), areas: facets.cities },
            ].map(
              ({ title, areas }) =>
                areas.length > 0 && (
                  <div key={title}>
                    <h3>{title}</h3>
                    {areas.map(({ value, count }) => (
                      <Link
                        key={value}
                        href={`/find-agent?territory=${encodeURIComponent(value)}#directory`}
                      >
                        {value}
                        <span>
                          {count} {count === 1 ? "agent" : "agents"}
                        </span>
                        <ArrowRight size={15} />
                      </Link>
                    ))}
                  </div>
                )
            )}
          </div>
        </section>
      )}
      <section className={`${e.wrap} ${s.guide}`} id="credentials">
        <div>
          <p className={e.kicker}>{copyText('discovery.credentialReview')}</p>
          <h2>
            {copyText('propertyTools.whatDoesTheVerifiedBadgeMean')}
          </h2>
          <p className={e.intro}>
            {copyText('propertyTools.weCheckTheIssuingBodyRegistrationDetailsAndValidity')}
          </p>
          {!unavailable && (
            <p className={s.count}>
              <BadgeCheck size={18} />
              {copyText('propertyTools.credentials', { records: facets.credentialRecords, profiles: facets.listedAgents })}
            </p>
          )}
          <Link href="/contact-us" className={e.link}>
            {copyText('discovery.reportIncorrectInformation')} <ArrowRight size={16} />
          </Link>
        </div>
        <FaqAccordion faqs={FAQS} />
      </section>
      <section className={s.join}>
        <div className={e.wrap}>
          <div>
            <h2>{copyText('discovery.areYouARealEstateProfessional')}</h2>
            <p className={e.intro}>
              {copyText('propertyTools.addYourServicesAreasAndCredentialsSoClientsCan')}
            </p>
          </div>
          <div className={e.actions}>
            <Link className={e.button} href="/sign-up?role=agent">
              {copyText('discovery.joinTheDirectory')} <ArrowRight size={16} />
            </Link>
            <Link className={e.link} href="/verification">
              {copyText('discovery.learnAboutVerification')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
