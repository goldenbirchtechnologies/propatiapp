import * as React from 'react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

export type PageBreadcrumbItem = string | { label: string; href?: string };

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: PageBreadcrumbItem[];
  className?: string;
}

function normalizeBreadcrumb(item: PageBreadcrumbItem) {
  return typeof item === 'string' ? { label: item } : item;
}

function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between',
        className
      )}
    >
      <div className="min-w-0">
        {breadcrumb?.length ? (
          <nav
            aria-label="Breadcrumb"
            className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
          >
            {breadcrumb.map((item, index) => {
              const crumb = normalizeBreadcrumb(item);
              const current = index === breadcrumb.length - 1;
              return (
                <span key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-border">
                      /
                    </span>
                  ) : null}
                  {crumb.href && !current ? (
                    <Link href={crumb.href} className="transition-colors hover:text-foreground">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className={current ? 'text-foreground' : undefined}>{crumb.label}</span>
                  )}
                </span>
              );
            })}
          </nav>
        ) : null}

        <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
          {title}
        </h1>
        {description ? (
          <div className="mt-1 line-clamp-2 max-w-2xl text-sm leading-5 text-muted-foreground">
            {description}
          </div>
        ) : null}
      </div>

      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export { PageHeader };
