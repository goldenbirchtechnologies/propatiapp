"use client";

import { useTranslations } from 'next-intl';
import e from "../../_components/editorial.module.css";
import Link from "next/link";
import { RotateCcw, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DIRECTORY_CLASSIFICATIONS,
  DIRECTORY_CREDENTIAL_OPTIONS,
  DIRECTORY_EXPERIENCE_RANGES,
  DIRECTORY_RATING_OPTIONS,
  DIRECTORY_SERVICE_OPTIONS,
  DIRECTORY_SORT_OPTIONS,
  DIRECTORY_SPECIALIZATION_OPTIONS,
} from "@/lib/agents/directory-options";
import type { AgentDirectoryFacets } from "@/lib/agents/public-directory";

export type DirectoryCurrentFilters = {
  q?: string;
  territory?: string;
  board?: string;
  classification?: string;
  experience?: string;
  specialization?: string;
  service?: string;
  rating?: string;
  sort?: string;
};

const countByValue = (facets: Array<{ value: string; count: number }>) =>
  new Map(facets.map((facet) => [facet.value, facet.count]));

const activeFilterCount = (current: DirectoryCurrentFilters) =>
  [
    current.territory,
    current.board,
    current.classification,
    current.experience,
    current.specialization,
    current.service,
    current.rating,
  ].filter(Boolean).length;

function FilterFields({
  current,
  facets,
  idPrefix,
}: {
  current: DirectoryCurrentFilters;
  facets: AgentDirectoryFacets;
  idPrefix: string;
}) {
  const copyText = useTranslations();

  const boardCounts = countByValue(facets.boards);
  const classificationCounts = countByValue(facets.classifications);
  const experienceCounts = countByValue(facets.experience);
  const specializationCounts = countByValue(facets.specializations);
  const serviceCounts = countByValue(facets.services);

  const optionList = (
    options: ReadonlyArray<{ value: string; label: string }>,
    counts?: Map<string, number>
  ) =>
    options.map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
        {counts ? ` (${counts.get(option.value) ?? 0})` : ""}
      </option>
    ));

  return (
    <div className={`${e.fields} grid gap-4 sm:grid-cols-2`}>
      {current.q ? <input type="hidden" name="q" value={current.q} /> : null}
      {current.sort ? <input type="hidden" name="sort" value={current.sort} /> : null}

      <div>
        <label htmlFor={`${idPrefix}-territory`} className="text-sm font-medium text-foreground">
          {copyText('common.location')}
        </label>
        <select
          id={`${idPrefix}-territory`}
          name="territory"
          defaultValue={current.territory ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.allLocations')}</option>
          {facets.states.length > 0 ? (
            <optgroup label={copyText('discovery.states')}>
              {facets.states.map((facet) => (
                <option key={facet.value} value={facet.value}>
                  {facet.value} ({facet.count})
                </option>
              ))}
            </optgroup>
          ) : null}
          {facets.cities.length > 0 ? (
            <optgroup label={copyText('discovery.citiesAndNeighbourhoods')}>
              {facets.cities.map((facet) => (
                <option key={facet.value} value={facet.value}>
                  {facet.value} ({facet.count})
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-board`} className="text-sm font-medium text-foreground">
          {copyText('discovery.professionalCredential')}
        </label>
        <select
          id={`${idPrefix}-board`}
          name="board"
          defaultValue={current.board ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.allCredentialStatuses')}</option>
          {optionList(
            DIRECTORY_CREDENTIAL_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            })),
            boardCounts
          )}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-classification`}
          className="text-sm font-medium text-foreground"
        >
          {copyText('discovery.agentType')}
        </label>
        <select
          id={`${idPrefix}-classification`}
          name="classification"
          defaultValue={current.classification ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.allAgentTypes')}</option>
          {DIRECTORY_CLASSIFICATIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} ({classificationCounts.get(option.value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-experience`} className="text-sm font-medium text-foreground">
          {copyText('discovery.experience')}
        </label>
        <select
          id={`${idPrefix}-experience`}
          name="experience"
          defaultValue={current.experience ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.anyExperience')}</option>
          {DIRECTORY_EXPERIENCE_RANGES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} ({experienceCounts.get(option.value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-specialization`}
          className="text-sm font-medium text-foreground"
        >
          {copyText('discovery.propertySpecialisation')}
        </label>
        <select
          id={`${idPrefix}-specialization`}
          name="specialization"
          defaultValue={current.specialization ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.anySpecialisation')}</option>
          {DIRECTORY_SPECIALIZATION_OPTIONS.filter(
            (value) => (specializationCounts.get(value) ?? 0) > 0
          ).map((value) => (
            <option key={value} value={value}>
              {value} ({specializationCounts.get(value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-service`} className="text-sm font-medium text-foreground">
          {copyText('propertyTools.service')}
        </label>
        <select
          id={`${idPrefix}-service`}
          name="service"
          defaultValue={current.service ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.anyService')}</option>
          {DIRECTORY_SERVICE_OPTIONS.filter((value) => (serviceCounts.get(value) ?? 0) > 0).map(
            (value) => (
              <option key={value} value={value}>
                {value} ({serviceCounts.get(value) ?? 0})
              </option>
            )
          )}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-rating`} className="text-sm font-medium text-foreground">
          {copyText('discovery.reviews')}
        </label>
        <select
          id={`${idPrefix}-rating`}
          name="rating"
          defaultValue={current.rating ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{copyText('discovery.anyReviewStatus')}</option>
          {DIRECTORY_RATING_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-end gap-2 pt-1 max-sm:sticky max-sm:-bottom-5 max-sm:-mx-5 max-sm:border-t max-sm:border-border max-sm:bg-popover max-sm:px-5 max-sm:py-3">
        <Button specular type="submit" className="h-11 flex-1">
          {copyText('discovery.applyFilters')}
        </Button>
        <Button asChild type="button" variant="outline" className="h-11 px-3">
          <Link href="/find-agent" aria-label={copyText('discovery.clearAllDirectoryFilters')}>
            <RotateCcw className="size-4" aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function DirectoryFilterDialog({
  current,
  facets,
}: {
  current: DirectoryCurrentFilters;
  facets: AgentDirectoryFacets;
}) {
  const copyText = useTranslations();

  const count = activeFilterCount(current);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 border-border bg-background">
          <SlidersHorizontal className="size-4" aria-hidden />
          {copyText('common.filters')}
          {count > 0 ? (
            <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
              {count}
            </span>
          ) : null}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-x-hidden rounded-[14px] p-5 max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[18px]">
        <DialogHeader className="-mx-5 -mt-5 px-5 py-4 pr-14">
          <DialogTitle>{copyText('discovery.filterAgents')}</DialogTitle>
          <DialogDescription>
            {copyText('discovery.chooseTheCredentialExperienceAndServiceDetailsThatMatter')}
          </DialogDescription>
        </DialogHeader>
        <form action="/find-agent#directory" method="get">
          <FilterFields current={current} facets={facets} idPrefix="mobile-directory-filter" />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DirectorySort({
  value,
  params,
}: {
  value: string;
  params: Record<string, string | undefined>;
}) {
  const copyText = useTranslations();

  return (
    <form action="/find-agent#directory" method="get" className="flex items-center gap-2">
      {Object.entries(params).map(([name, paramValue]) =>
        paramValue && name !== "sort" && name !== "page" ? (
          <input key={name} type="hidden" name={name} value={paramValue} />
        ) : null
      )}
      <label htmlFor="directory-sort" className="shrink-0 text-sm text-muted-foreground">
        {copyText('discovery.sortBy')}
      </label>
      <select
        id="directory-sort"
        name="sort"
        defaultValue={value}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="h-11 min-w-0 rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm font-medium text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {DIRECTORY_SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <noscript>
        <Button type="submit" variant="outline" className="h-10">
          {copyText('discovery.apply')}
        </Button>
      </noscript>
    </form>
  );
}
