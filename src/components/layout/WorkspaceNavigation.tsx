'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  getWorkspaceBreadcrumbs,
  getWorkspaceTabs,
  getWorkspaceContext,
} from '@/lib/workspace-navigation';

interface WorkspaceNavigationProps {
  userRole?: string;
}

function isActivePath(pathname: string, href: string) {
  const hrefPath = href.split('?')[0];
  return pathname === hrefPath || pathname.startsWith(`${hrefPath}/`);
}

export default function WorkspaceNavigation({ userRole }: WorkspaceNavigationProps) {
  const pathname = usePathname() || '';
  const context = getWorkspaceContext(userRole, pathname);
  const breadcrumbs = getWorkspaceBreadcrumbs(userRole, pathname);
  const { group, tabs } = getWorkspaceTabs(userRole, pathname);
  const estateTab = userRole === 'estate_manager'
    ? pathname.startsWith('/dashboard/estate-manager/portfolio/buildings/') ? 'buildings'
      : pathname.startsWith('/dashboard/estate-manager/units/') ? 'units'
        : pathname.startsWith('/dashboard/estate-manager/listings/') ? 'listings' : null
    : null;
  const activeTab = (estateTab && tabs.find((tab) => tab.href.endsWith(`?tab=${estateTab}`))) || tabs
    .filter((tab) => isActivePath(pathname, tab.href))
    .sort((a, b) => b.href.split('?')[0].length - a.href.split('?')[0].length)[0];

  if (!context || !group) return null;
  // The building workspace owns its breadcrumb and entity tabs.
  if (userRole === 'estate_manager' && /^\/dashboard\/estate-manager\/portfolio\/buildings\/[^/]+$/.test(pathname) && !pathname.endsWith('/new')) return null;

  const isEstateFinance = group.label === 'Estate Finance';
  // Unit detail has its own breadcrumb and tabs. Keep workspace navigation in
  // normal flow so two sticky navigation layers cannot obscure its content.
  const isUnitDetail = userRole === 'estate_manager' && /^\/dashboard\/estate-manager\/units\/[^/]+$/.test(pathname);

  return (
    <div className={cn('relative -mx-4 mb-4 overflow-hidden border-b border-border bg-background/95 backdrop-blur-md', isEstateFinance ? 'z-20 shadow-[0_1px_0_rgba(24,24,27,0.04)]' : 'z-10', !isUnitDetail && !/^\/dashboard\/estate-manager\/(profile|verification|onboarding|subscription|organizations)(\/|$)/.test(pathname) && 'sticky top-[var(--topbar-height)]')}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="flex min-h-8 items-center overflow-x-auto py-1.5 text-xs text-muted-foreground"
        >
          <ol className="flex items-center gap-1.5 whitespace-nowrap">
            {breadcrumbs.map((crumb, index) => {
              const current = index === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
                  {index > 0 ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-border" aria-hidden="true" />
                  ) : null}
                  {crumb.href && !current ? (
                    <Link
                      href={crumb.href}
                      className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={cn(current && 'font-medium text-foreground')}
                      aria-current={current ? 'page' : undefined}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        {tabs.length > 0 && !(userRole === 'estate_manager' && pathname === '/dashboard/estate-manager/portfolio') ? (
          <nav
            aria-label={`${group.label} sections`}
            className={cn('-mb-px flex gap-6 overflow-x-auto', isEstateFinance ? 'pb-1' : '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden')}
          >
            {tabs.map((tab) => {
              const active = activeTab?.href === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex min-h-11 shrink-0 items-center border-b-2 pt-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    active
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
                  )}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
