'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { estateMenuPath } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import {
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
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const pathname = usePathname() || '';
  const context = getWorkspaceContext(userRole, pathname);
  const { group, tabs } = getWorkspaceTabs(userRole, pathname);
  const estatePath = userRole === 'estate_manager' ? estateMenuPath(pathname, null) : null;
  const activeTab = tabs.find(tab => tab.href === estatePath) ?? tabs
    .filter((tab) => isActivePath(pathname, tab.href))
    .sort((a, b) => b.href.split('?')[0].length - a.href.split('?')[0].length)[0];

  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    if (userRole !== 'estate_manager' || !strip.current) return;
    const active = strip.current.querySelector<HTMLElement>('[aria-current="page"]');
    if (active) strip.current.scrollLeft = active.offsetLeft - (strip.current.clientWidth - active.offsetWidth) / 2;
  }, [pathname, userRole]);
  if (!context || !group) return null;
  // The building workspace owns its entity tabs.
  if (userRole === 'estate_manager' && /^\/dashboard\/estate-manager\/portfolio\/buildings\/[^/]+$/.test(pathname) && !pathname.endsWith('/new')) return null;

  const isEstateFinance = group.label === 'Estate Finance';
  const showTabs = tabs.length > 0 && !(userRole === 'estate_manager' && pathname === '/dashboard/estate-manager/portfolio');
  if (!showTabs) return null;

  // Keep unit detail tabs in normal flow to avoid covering its content.
  const isUnitDetail = userRole === 'estate_manager' && /^\/dashboard\/estate-manager\/units\/[^/]+$/.test(pathname);

  return (
    <div className={cn('relative -mx-4 mb-4 overflow-hidden border-b border-border bg-background/95 backdrop-blur-md', userRole === 'estate_manager' && 'em-sections', userRole === 'landlord' && 'landlord-workspace-nav', isEstateFinance ? 'z-20 shadow-[0_1px_0_rgba(24,24,27,0.04)]' : 'z-10', !isUnitDetail && !/^\/dashboard\/estate-manager\/(profile|verification|onboarding|subscription|organizations)(\/|$)/.test(pathname) && 'sticky top-[var(--topbar-height)]')}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {showTabs ? (
          <nav ref={strip}
            aria-label={copyText('sections.sections', {group: localLabel(group.label) || group.label})}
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
                  {localLabel(tab.label)}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
