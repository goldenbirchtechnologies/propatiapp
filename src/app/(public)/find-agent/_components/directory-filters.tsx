"use client";

import * as React from "react";
import Link from "next/link";
import { ListFilter, RotateCcw, SlidersHorizontal } from "lucide-react";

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
  const boardCounts = countByValue(facets.boards);
  const classificationCounts = countByValue(facets.classifications);
  const experienceCounts = countByValue(facets.experience);
  const specializationCounts = countByValue(facets.specializations);
  const serviceCounts = countByValue(facets.services);

  const optionList = (
    options: ReadonlyArray<{ value: string; label: string }>,
    counts?: Map<string, number>,
  ) =>
    options.map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
        {counts ? ` (${counts.get(option.value) ?? 0})` : ""}
      </option>
    ));

  return (
    <div className="space-y-5">
      {current.q ? <input type="hidden" name="q" value={current.q} /> : null}
      {current.sort ? (
        <input type="hidden" name="sort" value={current.sort} />
      ) : null}

      <div>
        <label
          htmlFor={`${idPrefix}-territory`}
          className="text-sm font-medium text-foreground"
        >
          Location
        </label>
        <select
          id={`${idPrefix}-territory`}
          name="territory"
          defaultValue={current.territory ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">All locations</option>
          {facets.states.length > 0 ? (
            <optgroup label="States">
              {facets.states.map((facet) => (
                <option key={facet.value} value={facet.value}>
                  {facet.value} ({facet.count})
                </option>
              ))}
            </optgroup>
          ) : null}
          {facets.cities.length > 0 ? (
            <optgroup label="Cities and neighbourhoods">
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
        <label
          htmlFor={`${idPrefix}-board`}
          className="text-sm font-medium text-foreground"
        >
          Professional credential
        </label>
        <select
          id={`${idPrefix}-board`}
          name="board"
          defaultValue={current.board ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Any verified credential</option>
          {optionList(
            DIRECTORY_CREDENTIAL_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            })),
            boardCounts,
          )}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-classification`}
          className="text-sm font-medium text-foreground"
        >
          Agent type
        </label>
        <select
          id={`${idPrefix}-classification`}
          name="classification"
          defaultValue={current.classification ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">All agent types</option>
          {DIRECTORY_CLASSIFICATIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} ({classificationCounts.get(option.value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-experience`}
          className="text-sm font-medium text-foreground"
        >
          Experience
        </label>
        <select
          id={`${idPrefix}-experience`}
          name="experience"
          defaultValue={current.experience ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Any experience</option>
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
          Property specialisation
        </label>
        <select
          id={`${idPrefix}-specialization`}
          name="specialization"
          defaultValue={current.specialization ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Any specialisation</option>
          {DIRECTORY_SPECIALIZATION_OPTIONS.filter(
            (value) => (specializationCounts.get(value) ?? 0) > 0,
          ).map((value) => (
            <option key={value} value={value}>
              {value} ({specializationCounts.get(value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-service`}
          className="text-sm font-medium text-foreground"
        >
          Service
        </label>
        <select
          id={`${idPrefix}-service`}
          name="service"
          defaultValue={current.service ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Any service</option>
          {DIRECTORY_SERVICE_OPTIONS.filter(
            (value) => (serviceCounts.get(value) ?? 0) > 0,
          ).map((value) => (
            <option key={value} value={value}>
              {value} ({serviceCounts.get(value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-rating`}
          className="text-sm font-medium text-foreground"
        >
          Reviews
        </label>
        <select
          id={`${idPrefix}-rating`}
          name="rating"
          defaultValue={current.rating ?? ""}
          className="mt-1.5 h-10 w-full rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Any review status</option>
          {DIRECTORY_RATING_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" className="h-10 flex-1">
          Apply filters
        </Button>
        <Button asChild type="button" variant="outline" className="h-10 px-3">
          <Link href="/find-agent" aria-label="Clear all directory filters">
            <RotateCcw className="size-4" aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function DirectoryFilterPanel({
  current,
  facets,
}: {
  current: DirectoryCurrentFilters;
  facets: AgentDirectoryFacets;
}) {
  return (
    <aside className="hidden lg:block">
      <form
        action="/find-agent"
        method="get"
        className="sticky top-24 rounded-[var(--radius-card)] border border-border bg-card p-5 shadow-sm"
      >
        <div className="mb-5 flex items-center gap-2 border-b border-border pb-4">
          <SlidersHorizontal className="size-4 text-primary" aria-hidden />
          <h2 className="text-base font-semibold text-foreground">
            Filter agents
          </h2>
        </div>
        <FilterFields
          current={current}
          facets={facets}
          idPrefix="desktop-directory-filter"
        />
      </form>
    </aside>
  );
}

export function DirectoryFilterDialog({
  current,
  facets,
}: {
  current: DirectoryCurrentFilters;
  facets: AgentDirectoryFacets;
}) {
  const count = activeFilterCount(current);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-10 border-border bg-background"
        >
          <ListFilter className="size-4" aria-hidden />
          Filters
          {count > 0 ? (
            <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
              {count}
            </span>
          ) : null}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] rounded-[14px] p-5 max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[18px]">
        <DialogHeader className="-mx-5 -mt-5 px-5 py-4 pr-14">
          <DialogTitle>Filter verified agents</DialogTitle>
          <DialogDescription>
            Choose the credential, experience and service details that matter to
            your search.
          </DialogDescription>
        </DialogHeader>
        <form action="/find-agent" method="get">
          <FilterFields
            current={current}
            facets={facets}
            idPrefix="mobile-directory-filter"
          />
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
  return (
    <form action="/find-agent" method="get" className="flex items-center gap-2">
      {Object.entries(params).map(([name, paramValue]) =>
        paramValue && name !== "sort" && name !== "page" ? (
          <input key={name} type="hidden" name={name} value={paramValue} />
        ) : null,
      )}
      <label
        htmlFor="directory-sort"
        className="shrink-0 text-sm text-muted-foreground"
      >
        Sort by
      </label>
      <select
        id="directory-sort"
        name="sort"
        defaultValue={value}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="h-10 rounded-[var(--radius-btn)] border border-border bg-background px-3 text-sm font-medium text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {DIRECTORY_SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <noscript>
        <Button type="submit" variant="outline" className="h-10">
          Apply
        </Button>
      </noscript>
    </form>
  );
}
