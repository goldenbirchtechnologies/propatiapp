'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import biz from '@/components/agent/workspace/business.module.css';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Sun, Moon, Menu, LifeBuoy, MessageSquare, ChevronRight } from 'lucide-react';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import { NotificationsBell } from '@/components/notifications/notifications-bell';
import GlobalSearch from './GlobalSearch';
import CommandPalette from './CommandPalette';
import AgentWorkspaceNavigation from './AgentWorkspaceNavigation';
import WorkspaceNavigation from './WorkspaceNavigation';
import { SidebarOverlay } from '@/components/layout/sidebar';
import { TenantBreadcrumb, TenantSections } from './TenantSections';
import TenantWorkspaceSidebar from './TenantWorkspaceSidebar';
import CoOwnerInvitations from '@/components/onboarding/CoOwnerInvitations';
import { showCoOwnerInvitations } from '@/lib/account-role';
import styles from './tenant-workspace.module.css';
import { OnboardingOverlay } from '@/components/onboarding/OnboardingOverlay';
import { HeaderOverlayProvider } from '@/components/layout/header-overlay-context';
import { OrganizationSwitcher } from '@/components/organizations/OrganizationSwitcher';
import AccountMenu from '@/components/navigation/AccountMenu';
import { cn } from '@/lib/utils';
import { getDashboardPageTitle } from '@/lib/dashboard-titles';
import { getWorkspaceContext } from '@/lib/workspace-navigation';
import { useTheme } from '@/components/providers/ThemeProvider';
import { estateMenuPath, getActiveNavHref } from '@/lib/navigation';
import type { NavItem, NavSection } from '@/lib/navigation';

interface TenantRailShellProps {
  children: React.ReactNode;
  navigation: Array<NavItem | NavSection>;
  userRole?: string;
  userName?: string;
  userAvatar?: string;
  orgName?: string | null;
  quickAction?: { href: string; label: string; icon?: React.ReactNode };
  hideGlobalSearch?: boolean;
  hideOnboardingOverlay?: boolean;
}

type RailEntry = { kind: 'item'; item: NavItem } | { kind: 'divider'; key: string };

function flattenNav(navigation: Array<NavItem | NavSection>): RailEntry[] {
  const out: RailEntry[] = [];
  navigation.forEach((entry, i) => {
    if ('items' in entry) {
      if (out.length > 0) out.push({ kind: 'divider', key: `div-${i}` });
      (entry as NavSection).items.forEach((item) => out.push({ kind: 'item', item }));
    } else {
      out.push({ kind: 'item', item: entry as NavItem });
    }
  });
  return out;
}

export default function TenantRailShell({
  children,
  navigation,
  userRole,
  userName,
  userAvatar,
  orgName,
  quickAction,
  hideGlobalSearch = false,
  hideOnboardingOverlay = false,
}: TenantRailShellProps) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const { resolvedTheme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const estate = userRole === 'estate_manager';
  const tenant = userRole === 'tenant';
  const isTenantFinance = userRole === 'tenant' && /^\/dashboard\/tenant\/(payments|receipts|invoices)(\/|$)/.test(pathname || '');
  const isInbox = (tenant && pathname.startsWith('/dashboard/tenant/messages/')) || /^\/dashboard\/[^/]+\/messages\/?$/.test(pathname);
  const peopleView = userRole === 'landlord' && /^\/dashboard\/landlord\/(tenants|applications|screening|agents)(\/|$)/.test(pathname);
  const agent = userRole === 'agent';
  const landlord = userRole === 'landlord';
  const sharedSidebar = tenant || agent || landlord || estate;
  const tab = useSearchParams().get('tab');
  const agentAccountOrFinance = agent && /^\/dashboard\/agent\/(commissions|commission-ledger|withdrawals|invoices|statements|payments|profile|verifications|reputation)\/?$/.test(pathname);
  const agentBusiness = agentAccountOrFinance || agent && /^\/dashboard\/agent\/(electricity|maintenance|turnover|inspections|documents|collections|schedule|invites|listings|market|analytics|clients|leads|applications|pipeline|deals|agreements|buy|sell|rents)(?:\/|$)/.test(pathname);
  const agentPortfolio = agentBusiness || agent && /^\/dashboard\/agent(?:\/properties(?:\/.*)?)?$/.test(pathname);
  const landlordGroup = userRole === 'landlord' ? getWorkspaceContext(userRole, pathname)?.group?.tabs[0]?.href : null;
  const propertyWorkspace = landlordGroup === '/dashboard/landlord/properties';
  const rentalView = landlordGroup === '/dashboard/landlord/rents';
  const documentsView = landlordGroup === '/dashboard/landlord/agreements';
  const operationsView = landlordGroup === '/dashboard/landlord/electricity';
  const landlordFinance = landlordGroup === '/dashboard/landlord/financials';
  const shortLetView = landlordGroup === '/dashboard/landlord/short-let';
  const accountView = landlordGroup === '/dashboard/landlord/profile';
  const landlordInspections = userRole === 'landlord' && pathname === '/dashboard/landlord/inspections';
  const inlineOnboarding = sharedSidebar && !estate;
  const navigationPath = shortLetView || accountView || documentsView || rentalView || landlordFinance ? landlordGroup
    : operationsView && pathname === '/dashboard/landlord/turnover' ? '/dashboard/landlord/maintenance'
    : propertyWorkspace ? '/dashboard/landlord/properties'
    : peopleView && !pathname.startsWith('/dashboard/landlord/agents') ? '/dashboard/landlord/tenants' : pathname;
  const scrollArea = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Nested property routes share the shell, including its scroll position.
    if (estate || shortLetView || accountView || landlordInspections || agentPortfolio || propertyWorkspace || rentalView || peopleView || tenant || documentsView || operationsView || landlordFinance) scrollArea.current?.scrollTo(0, 0);
  }, [estate, shortLetView, accountView, landlordInspections, agentPortfolio, propertyWorkspace, rentalView, peopleView, pathname, tenant, documentsView, operationsView, landlordFinance]);

  const pageTitle = useMemo(() => getDashboardPageTitle(pathname, userRole), [pathname, userRole]);

  useEffect(() => {
    document.title = pageTitle.split(' - ').map(part => localLabel(part)).join(' - ');
  }, [localLabel, pageTitle]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const isActive = (href: string) => {
    if (href === '/dashboard' || /^\/dashboard\/[^/]+$/.test(href)) return pathname === href;
    return navigationPath.startsWith(href);
  };

  const railEntries = useMemo(() => flattenNav(navigation), [navigation]);

  const notificationsHref = useMemo(() => {
    const items: NavItem[] = [];
    const visit = (item: NavItem) => {
      items.push(item);
      item.children?.forEach(visit);
    };

    navigation.forEach((entry) => {
      if ('items' in entry) entry.items.forEach(visit);
      else visit(entry);
    });

    const notificationItem = items.find(
      (item) => /^notifications$/i.test(item.label) && item.href
    );
    if (notificationItem?.href) return notificationItem.href;

    const dashboardItem = items.find(
      (item) => /^dashboard$/i.test(item.label) && item.href?.startsWith('/dashboard/')
    );
    return dashboardItem?.href ? `${dashboardItem.href}/notifications` : undefined;
  }, [navigation]);

  const messagesHref = useMemo(() => {
    const items: NavItem[] = [];
    const visit = (item: NavItem) => {
      items.push(item);
      item.children?.forEach(visit);
    };
    navigation.forEach((entry) => {
      if ('items' in entry) entry.items.forEach(visit);
      else visit(entry);
    });
    return items.find((item) => /^messages$/i.test(item.label) && item.href)?.href;
  }, [navigation]);

  const menuPath = estate ? estateMenuPath(pathname, tab) : landlord ? pathname
    .replace(/^\/dashboard\/landlord\/listing(?=\/|$)/, '/dashboard/landlord/properties')
    .replace(/^\/dashboard\/landlord\/agreement(?=\/|$)/, '/dashboard/landlord/agreements')
    .replace(/^\/dashboard\/landlord\/invoices(?=\/|$)/, '/dashboard/landlord/financials/invoices')
    .replace(/^\/dashboard\/verification(?=\/|$)/, '/dashboard/landlord/verification') : pathname;
  const activeHref = useMemo(
    () => (sharedSidebar ? getActiveNavHref(navigation, menuPath) : null),
    [sharedSidebar, navigation, menuPath]
  );
  const items = navigation.flatMap((entry) => 'items' in entry ? entry.items : [entry]);
  const activeItem = items.find((item) =>
    item.href === activeHref || item.children?.some((child) => child.href === activeHref)
  );
  const current = activeItem?.children?.find(item => item.href === activeHref) ?? activeItem;
  const currentLabel = estate && current?.href === '/dashboard/estate-manager' && pathname !== current.href
    ? pageTitle.split(' - ')[0]
    : current?.label;
  const detail = tenant && current && current.href !== pathname ? pageTitle.replace(/ - Tenant$/, '') : undefined;
  const bottomItems = items.filter((item) => sharedSidebar && !agent ? item.mobileLabel : !sharedSidebar || item.href).slice(0, 4);
  const MainArea = tenant || agent ? 'div' : 'main';

  const railButton = (item: NavItem) => {
    const active = item.children
      ? item.children.some((c) => isActive(c.href || ''))
      : isActive(item.href || '');
    return (
      <Link
        key={item.href || item.label}
        href={item.children ? item.children[0]?.href || '#' : item.href || '#'}
        aria-label={localLabel(item.label)}
        aria-current={active ? 'true' : undefined}
        title={localLabel(item.label)}
        className={cn(
          'group relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
          active
            ? 'bg-primary/15 text-primary dark:text-[#4edea3]'
            : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
        )}
      >
        {item.icon}
        {item.badge != null && item.badge !== '' && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
            {item.badge}
          </span>
        )}
        <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 dark:bg-zinc-800">
          {localLabel(item.label)}
        </span>
      </Link>
    );
  };

  return (
    <div className={cn('app-layout theme-tenant shell-tenant isolate', sharedSidebar && styles.workspace, tenant && styles.tenant, agent && styles.agent, userRole === 'landlord' && 'shell-landlord', userRole === 'estate_manager' && 'shell-estate', isTenantFinance && 'shell-finance', isInbox && 'shell-inbox')}>
      {sharedSidebar ? (
        <TenantWorkspaceSidebar role={userRole} navigation={navigation} activeHref={activeHref} mobileOpen={drawerOpen} onMobileChange={setDrawerOpen} />
      ) : (
        <SidebarOverlay isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
      )}

      {/* Fallback rail for roles without the workspace sidebar. */}
      {!sharedSidebar && (
        <aside
          className="hidden w-[72px] flex-shrink-0 flex-col items-center gap-1 border-r border-zinc-200 bg-white py-4 lg:flex dark:border-white/[0.07] dark:bg-[#09090b]"
          role="navigation"
          aria-label={copyText('navigation.mainNavigation')}
        >
          <div className="mb-3">
            <PropatiBoxLogo href="/dashboard" size="sm" variant="iconOnly" />
          </div>

          {quickAction && (
            <Link
              href={quickAction.href}
              aria-label={localLabel(quickAction.label)}
              title={localLabel(quickAction.label)}
              className="group relative mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white transition-colors hover:bg-primary"
            >
              {quickAction.icon || <span className="text-lg font-semibold">+</span>}
              <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 dark:bg-zinc-800">
                {localLabel(quickAction.label)}
              </span>
            </Link>
          )}

          <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto" aria-label={copyText('navigation.dashboardNavigation')}>
            {railEntries.map((entry) =>
              entry.kind === 'divider' ? (
                <div key={entry.key} className="my-2 h-px w-8 bg-zinc-200 dark:bg-white/[0.08]" />
              ) : (
                railButton(entry.item)
              )
            )}
          </nav>
        </aside>
      )}

      <MainArea className="main-area bg-background flex-1 min-w-0">
        {/* Minimal topbar */}
        <header
          className={cn("topbar sticky top-0 z-30 h-[var(--topbar-height)] min-h-[var(--topbar-height)] shrink-0 overflow-visible border-b border-border bg-background/95 dark:border-white/[0.07]", sharedSidebar ? styles.header : "backdrop-blur-md", userRole === 'landlord' && 'landlord-topbar')}
        >
          <button
            className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 lg:hidden dark:text-zinc-400 dark:hover:bg-white/[0.06]"
            onClick={() => setDrawerOpen(true)}
            aria-label={copyText('navigation.openMenu')}
          >
            <Menu className="h-5 w-5" />
          </button>
          {tenant && <TenantBreadcrumb parent={activeItem} current={current} detail={detail} pathname={pathname} />}
          {(agent || landlord || estate) && (
            <div className={styles.crumb}>
              <span>{estate ? <OrganizationSwitcher name={orgName} /> : landlord ? copyText('navigation.landlord') : copyText('navigation.agent')}</span><ChevronRight size={14} aria-hidden />
              <strong>{localLabel(currentLabel) || copyText('navigation.dashboard')}</strong>
            </div>
          )}
          {!hideGlobalSearch && <GlobalSearch userRole={userRole} />}
          <CommandPalette userRole={userRole} />

          <div className={sharedSidebar ? styles.tools : 'ml-auto flex shrink-0 items-center gap-1 sm:gap-2'}>
            <LocaleSwitcher />
            {messagesHref ? (
              <Link
                href={messagesHref}
                className="hidden h-9 w-9 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 sm:flex dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                aria-label={copyText('navigation.openMessages')}
                title={copyText('navigation.messages')}
              >
                <MessageSquare className="h-[18px] w-[18px]" />
              </Link>
            ) : null}
            {!sharedSidebar && <Link
              href="/support"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              aria-label={copyText("navigation.helpAndSupport")}
              title={copyText("navigation.helpAndSupport")}
            >
              <LifeBuoy className="h-[18px] w-[18px]" />
            </Link>}
            <button
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              aria-label={resolvedTheme === 'dark' ? copyText('navigation.lightMode') : copyText('navigation.darkMode')}
              title={resolvedTheme === 'dark' ? copyText('navigation.lightMode') : copyText('navigation.darkMode')}
            >
              {resolvedTheme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <HeaderOverlayProvider>
              <NotificationsBell
                position="right"
                userRole={userRole}
                viewAllHref={notificationsHref}
              />
              <AccountMenu
                navigation={navigation}
                userRole={userRole}
                userName={userName}
                userAvatar={userAvatar}
              />
            </HeaderOverlayProvider>
          </div>
        </header>

        <div ref={scrollArea} id={tenant || agent ? undefined : 'main-content'} className={cn('content-area bg-background pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6', tenant && !isInbox && styles.tenantContent, tenant && pathname === '/dashboard/tenant' && styles.home, agentPortfolio && styles.agentContent, agentBusiness && biz.canvas, userRole === 'landlord' && 'landlord-content')}>
          {!isInbox && (tenant ? (
            <TenantSections items={items} parent={activeItem} current={current} />
          ) : userRole === 'agent' ? (
            <AgentWorkspaceNavigation userRole={userRole} />
          ) : (
            <WorkspaceNavigation userRole={userRole} />
          ))}
          {!isInbox && !hideOnboardingOverlay && estate && pathname !== '/dashboard/estate-manager' && <OnboardingOverlay />}
          {showCoOwnerInvitations(userRole, pathname) && <CoOwnerInvitations />}
          {tenant && !isInbox ? <div className={styles.page}>{children}</div> : agentBusiness ? <main id="main-content" className={biz.workspace}>{children}</main> : children}
          {!isInbox && !hideOnboardingOverlay && inlineOnboarding && <OnboardingOverlay inline />}
        </div>

        {/* Minimal mobile bottom nav: 4 primary items + menu */}
        <nav
          className="fixed inset-x-0 bottom-0 z-50 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch justify-around border-t border-zinc-200 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden dark:border-white/[0.07] dark:bg-[#09090b]/95"
          aria-label={copyText('navigation.mobileNavigation')}
        >
          {bottomItems.map((item) => {
            const active = sharedSidebar
              ? item.href === activeItem?.href
              : isActive(item.href || '');
            return (
              <Link
                key={item.href}
                href={item.href || '#'}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors',
                  active ? 'text-primary dark:text-[#4edea3]' : 'text-zinc-500 dark:text-zinc-400'
                )}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
                {item.icon}
                <span className="text-center leading-tight [overflow-wrap:anywhere]">{localLabel(item.mobileLabel ?? item.label.split(' ')[0])}</span>
              </Link>
            );
          })}
          <button
            onClick={() => setDrawerOpen(true)}
            aria-label={copyText('navigation.moreNavigation')}
            aria-expanded={drawerOpen}
            data-current={sharedSidebar && !agent && !activeItem?.mobileLabel}
            className="flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium text-zinc-500 transition-colors dark:text-zinc-400"
          >
            <Menu className="h-5 w-5" />
            <span className="leading-none">{copyText('navigation.more')}</span>
          </button>
        </nav>
      </MainArea>

      {!isInbox && !hideOnboardingOverlay && userRole !== 'estate_manager' && !inlineOnboarding && <OnboardingOverlay />}
    </div>
  );
}
