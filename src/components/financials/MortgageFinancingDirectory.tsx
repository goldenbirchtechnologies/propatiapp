'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ChevronDown, Search, SearchX, X } from 'lucide-react';
import {
  financingResources,
  type FinancingCategory,
  type FinancingResource,
} from '@/lib/mortgage-financing';

const categories = [
  'All options',
  'Government schemes',
  'Commercial banks',
  'Mortgage banks',
  'Housing programmes',
  'Finance resources',
] as const;

const marks: Record<FinancingCategory, string> = {
  'Government schemes': 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100',
  'Commercial banks': 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100',
  'Mortgage banks': 'bg-teal-100 text-teal-900 dark:bg-teal-900 dark:text-teal-100',
  'Housing programmes': 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
  'Finance resources': 'bg-[var(--market-soft)] text-foreground',
};

type Filter = (typeof categories)[number];

export function MortgageFinancingDirectory() {
  const copyText = useTranslations();

  const [category, setCategory] = useState<Filter>('All options');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const search = query.toLowerCase().trim();
  const featured = !search && category === 'All options';
  const visible = financingResources.filter((resource) => {
    if (featured) return showAll || resource.featured;
    if (category !== 'All options' && resource.category !== category) return false;
    return [resource.name, resource.description, resource.category, resource.initials].some(
      (text) => text.toLowerCase().includes(search)
    );
  });

  function filter(next: Filter) {
    setCategory(next);
    setShowAll(false);
  }

  return (
    <section
      id="financing-options"
      aria-labelledby="financing-title"
      className="mt-10 scroll-mt-24 border-t border-border pb-12 pt-9 md:mt-14 md:pb-16 md:pt-12"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="financing-title"
            className="text-[1.625rem] font-semibold leading-tight tracking-[-0.04em] sm:text-[2rem]"
          >
            Home financing options
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            Compare mortgage lenders, housing schemes and finance resources in Nigeria.
          </p>
        </div>
        <div className="relative lg:w-80">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
          />
          <input
            aria-label="Search financing options"
            className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-10 text-sm text-foreground placeholder:opacity-100"
            placeholder="Search lenders or schemes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
              aria-label={copyText('workspace.clearSearch')}
              onClick={() => setQuery('')}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>
      <div
        className="mt-3 hidden gap-6 border-b border-border lg:flex"
        role="group"
        aria-label="Financing categories"
      >
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={category === item}
            className="-mb-px border-b-2 border-transparent py-4 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary aria-pressed:border-primary aria-pressed:text-primary"
            onClick={() => filter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <select
        className="mt-3 h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold lg:hidden"
        aria-label="Financing category"
        value={category}
        onChange={(event) => filter(event.target.value as Filter)}
      >
        {categories.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <p role="status" className="sr-only">
        {visible.length} {featured && !showAll ? 'featured' : ''} financing options
      </p>
      <div className="mt-5 divide-y divide-border rounded-2xl border border-border bg-card">
        {visible.map((resource) => (
          <FinancingRow key={resource.id} resource={resource} />
        ))}
        {!visible.length && (
          <div className="p-8 text-center text-sm">
            <SearchX className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden="true" />
            <p>No financing options match your search and category.</p>
            <button
              type="button"
              className="mt-3 font-semibold text-primary hover:underline"
              onClick={() => {
                filter('All options');
                setQuery('');
              }}
            >
              {copyText('common.clearFilters')}
            </button>
          </div>
        )}
      </div>
      {featured && (
        <div className="mt-5 text-center">
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold transition-colors hover:border-primary hover:text-primary"
            onClick={() => {
              if (showAll) document.getElementById('financing-options')?.scrollIntoView();
              setShowAll(!showAll);
            }}
          >
            {showAll ? 'Show featured options' : `View all ${financingResources.length} options`}
            <ChevronDown aria-hidden="true" className={`size-4 ${showAll ? 'rotate-180' : ''}`} />
          </button>
        </div>
      )}
      <div className="mt-9 flex flex-col items-start justify-between gap-5 border-t border-border pt-6 sm:flex-row sm:items-center">
        <p className="max-w-3xl text-xs leading-5 text-muted-foreground">
          Providers may change rates, loan limits and eligibility at any time. Confirm terms and
          availability directly with them. PropatiBox does not issue mortgages and has no
          affiliation with the listed institutions unless stated.
        </p>
        <Link
          href="/properties"
          className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-primary hover:text-primary hover:underline"
        >
          {copyText('discovery.browseAllProperties')} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span>
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className="mt-1 block font-semibold tabular-nums">{value}</span>
    </span>
  );
}

function FinancingRow({ resource }: { resource: FinancingResource }) {
  const {
    name,
    category,
    initials,
    interestRate,
    maxLoan,
    tenure,
    description,
    equity,
    coverage,
    status,
    website,
  } = resource;
  const hasRates = Boolean(interestRate || maxLoan || tenure);
  return (
    <details className="group scroll-mt-24 first:rounded-t-2xl last:rounded-b-2xl open:bg-[var(--market-pill)]">
      <summary className="grid cursor-pointer list-none grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 rounded-xl px-4 py-4 transition-colors hover:bg-[var(--market-soft)] sm:gap-x-4 sm:px-6 sm:py-5 lg:grid-cols-[auto_2fr_3fr_auto] [&::-webkit-details-marker]:hidden">
        <span
          className={`grid size-10 place-items-center rounded-xl text-sm font-semibold ${marks[category]}`}
          aria-hidden="true"
        >
          {initials}
        </span>
        <span>
          <span className="block text-[15px] font-semibold leading-snug tracking-[-0.015em]">
            {name}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">{category}</span>
        </span>
        {hasRates ? (
          <span className="col-span-3 grid grid-cols-3 gap-3 text-xs leading-5 sm:text-[13px] lg:col-span-1">
            {interestRate && <Fact label="Interest" value={interestRate} />}
            {maxLoan && <Fact label="Maximum loan" value={maxLoan} />}
            {tenure && <Fact label="Term" value={tenure} />}
          </span>
        ) : (
          <span className="col-span-3 text-[13px] leading-5 text-muted-foreground lg:col-span-1">
            {description}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className="col-start-3 row-start-1 size-[18px] text-muted-foreground transition-transform group-open:rotate-180 lg:col-start-4"
        />
      </summary>
      <div className="mx-4 flex flex-col items-start justify-between gap-4 border-t border-border py-5 text-[13px] leading-5 sm:mx-6 sm:flex-row sm:items-center sm:pl-14">
        <div className="space-y-1.5">
          {hasRates && <p>{description}</p>}
          {equity && (
            <p>
              <strong>Equity</strong> · {equity}
            </p>
          )}
          {coverage && (
            <p>
              <strong>Coverage</strong> · {coverage}
            </p>
          )}
          <p className="text-muted-foreground">{status}</p>
        </div>
        <a
          href={website}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 font-semibold text-primary hover:text-primary hover:underline"
        >
          {category === 'Mortgage banks' ? 'Visit MBAN directory' : 'Visit official website'}
          <ArrowUpRight className="size-4" aria-hidden="true" />
          <span className="sr-only"> for {name} (opens in a new tab)</span>
        </a>
      </div>
    </details>
  );
}
