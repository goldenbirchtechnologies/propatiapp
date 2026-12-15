'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Menu, X, Home, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tip from '@radix-ui/react-tooltip';
import styles from './landlord-navigation.module.css';
import { cn } from '@/lib/utils';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import type { NavItem, NavSection } from '@/lib/navigation';
import { useIsMobile } from '@/components/hooks/use-mobile';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';

/* ─── Helpers ──────────────────────────────────────────────────────────── */

function isActivePath(pathname: string | null, href?: string): boolean {
  if (!href || !pathname) return false;
  if (pathname === href) return true;
  if (/^\/dashboard\/[^/]+$/.test(href)) return false;
  return pathname.startsWith(`${href}/`);
}

function isItemActive(pathname: string | null, item: NavItem): boolean {
  if (isActivePath(pathname, item.href)) return true;
  return !!item.children?.some((child) => isActivePath(pathname, child.href));
}

/* ─── NavItemRenderer ──────────────────────────────────────────────────── */

interface NavItemRendererProps {
  item: NavItem;
  pathname: string | null;
  collapsed: boolean;
  onMobileClose?: () => void;
}

function NavItemRenderer({ item, pathname, collapsed, onMobileClose }: NavItemRendererProps) {
  const localLabel = useStaticLabel();

  const searchParams = useSearchParams();
  const active = isItemActive(pathname, item);
  return (
    <Tooltip label={item.label} enabled={collapsed}>
      <Link
        href={item.href || '#'}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        onClick={onMobileClose}
        className={cn(
          'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
          active
            ? 'bg-primary/10 text-primary ring-1 ring-primary/15 dark:bg-primary/15 dark:text-[#4edea3]'
            : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground',
          collapsed && 'justify-center px-2'
        )}
      >
        <span className={cn('shrink-0', collapsed && 'mx-auto')}>
          {item.icon ?? <Home className="h-4 w-4" />}
        </span>
        {!collapsed && <span className="truncate">{localLabel(item.label)}</span>}
        {!collapsed && item.badge != null && item.badge !== '' ? (
          <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
            {item.badge}
          </span>
        ) : null}
      </Link>
      {!collapsed && item.children && <div className="ml-5 mt-1 space-y-0.5">
        {item.children.map((child) => {
          const target = child.href || '';
          const tab = target.split('tab=')[1];
          const selected = tab
            ? (pathname?.includes('/portfolio/buildings/') ? tab === 'buildings' : pathname === item.href && searchParams.get('tab') === tab)
            : isActivePath(pathname, target);
          return <Link key={target} href={target} onClick={onMobileClose} aria-current={selected ? 'page' : undefined} className={cn('block rounded-md px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', selected ? 'bg-primary/10 font-semibold text-primary' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50')}>{localLabel(child.label)}</Link>;
        })}
      </div>}
    </Tooltip>
  );
}

/* ─── SectionRenderer ──────────────────────────────────────────────────── */

interface SectionRendererProps {
  section: NavSection;
  pathname: string | null;
  collapsed: boolean;
  onMobileClose?: () => void;
}

function SectionRenderer({ section, pathname, collapsed, onMobileClose }: SectionRendererProps) {
  const localLabel = useStaticLabel();

  const sectionHasActive = section.items.some((item) => isItemActive(pathname, item));

  return (
    <div
      className={cn('py-2', collapsed && 'border-t border-sidebar-border first:border-t-0')}
      role="group"
      aria-label={localLabel(section.title)}
    >
      {!collapsed ? (
        <p
          className={cn(
            'mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em]',
            sectionHasActive ? 'text-foreground' : 'text-sidebar-foreground/50'
          )}
        >
          {localLabel(section.title)}
        </p>
      ) : null}
      <div className="space-y-1">
        {section.items.map((item) => (
          <NavItemRenderer
            key={item.href || item.label}
            item={item}
            pathname={pathname}
            collapsed={collapsed}
            onMobileClose={onMobileClose}
          />
        ))}
      </div>
    </div>
  );
}

/* ─── Tooltip (simple CSS-based) ───────────────────────────────────────── */

function Tooltip({
  label,
  enabled,
  children,
}: {
  label: string;
  enabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="group relative">
      {children}
      <div
        className={cn(
          'pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 dark:bg-zinc-800',
          !enabled && 'hidden'
        )}
        role="tooltip"
      >
        {label}
        <div className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-zinc-900 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

/* ─── SidebarBody ──────────────────────────────────────────────────────── */

interface SidebarBodyProps {
  navigation: Array<NavItem | NavSection>;
  pathname: string | null;
  collapsed: boolean;
  onMobileClose?: () => void;
  roleLabel: string;
}

function SidebarBody({
  navigation,
  pathname,
  collapsed,
  onMobileClose,
  roleLabel,
}: SidebarBodyProps) {
  const entries = useMemo(() => {
    return navigation.map((entry) => {
      if ('items' in entry) return { kind: 'section' as const, section: entry as NavSection };
      return { kind: 'item' as const, item: entry as NavItem };
    });
  }, [navigation]);

  return (
    <>
      {/* Brand Header */}
      <div className="landlord-brand flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
        <Tooltip label="PropatiBox" enabled={collapsed}>
          <div className={cn('flex items-center gap-2', collapsed && 'justify-center')}>
            <div className="flex h-7 w-7 items-center justify-center rounded bg-sidebar-primary text-sidebar-primary-foreground">
              <PropatiBoxLogo size="sm" variant="iconOnly" />
            </div>
            {!collapsed && <span className="font-semibold text-sm text-sidebar-foreground">PropatiBox</span>}
          </div>
        </Tooltip>
        {!collapsed && (
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-500 dark:text-emerald-400">
            {roleLabel}
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="landlord-nav-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-label={`${roleLabel} navigation`}>
        <div className="space-y-0.5">
          {entries.map((entry) => {
            if (entry.kind === 'item') {
              return (
                <NavItemRenderer
                  key={entry.item.href || entry.item.label}
                  item={entry.item}
                  pathname={pathname}
                  collapsed={collapsed}
                  onMobileClose={onMobileClose}
                />
              );
            }
            const section = entry.section;
            return (
              <SectionRenderer
                key={section.title}
                section={section}
                pathname={pathname}
                collapsed={collapsed}
                onMobileClose={onMobileClose}
              />
            );
          })}
        </div>
      </nav>

    </>
  );
}

/* ─── Main LandlordSidebar ─────────────────────────────────────────────── */

export interface LandlordSidebarProps {
  /** Defaults to LANDLORD_NAVIGATION. Pass a different array only for testing. */
  navigation?: Array<NavItem | NavSection>;
  pathname?: string | null;
  className?: string;
  /** When true, sidebar is shown as a mobile drawer overlay */
  mobileOpen?: boolean;
  /** Called when the mobile drawer should close */
  onMobileClose?: () => void;
  roleLabel?: string;
}

export function LandlordSidebar({
  navigation,
  pathname = null,
  className,
  mobileOpen = false,
  onMobileClose,
  roleLabel = 'Landlord',
}: LandlordSidebarProps) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const isMobile = useIsMobile(1024);
  const [collapsed, setCollapsed] = useState(false);

  const nav = navigation ?? LANDLORD_NAVIGATION;

  useEffect(() => {
    setCollapsed(window.localStorage.getItem('propati-sidebar-collapsed') === 'true');
  }, []);

  const toggleCollapse = () => {
    setCollapsed((previous) => {
      const next = !previous;
      window.localStorage.setItem('propati-sidebar-collapsed', String(next));
      return next;
    });
  };

  if (roleLabel === 'Landlord') {
    const compact = !isMobile && collapsed;
    const body = (
      <>
        <div className={styles.brand}>
          <Link href="/dashboard/landlord" onClick={onMobileClose} aria-label="PropatiBox landlord dashboard">
            <PropatiBoxLogo size="md" variant="iconOnly" href={null} />
            {!compact && <span>PropatiBox<small>{copyText('sections.landlordWorkspace')}</small></span>}
          </Link>
          {isMobile && <Dialog.Close aria-label={copyText('navigation.closeMenu')}><X size={20} /></Dialog.Close>}
        </div>
        <Tip.Provider delayDuration={200}>
          <nav aria-label="Landlord navigation" className={styles.links}>
            {nav.map((entry) => {
              const title = 'items' in entry ? entry.title : '';
              const items = 'items' in entry ? entry.items : [entry];
              return (
                <div key={title || items[0].label} role="group" aria-label={title || undefined}>
                  {title && !compact && <p>{title}</p>}
                  {items.map((item) => {
                    const current = isItemActive(pathname, item);
                    const link = (
                      <Link key={item.label} href={item.href || '/dashboard/landlord'}
                        aria-label={localLabel(item.label)} aria-current={current ? 'page' : undefined}
                        onClick={onMobileClose}>
                        {item.icon}
                        {!compact && <span>{localLabel(item.label)}</span>}
                        {!compact && item.badge != null && <b>{item.badge}</b>}
                      </Link>
                    );
                    return !compact ? link : (
                      <Tip.Root key={item.label}>
                        <Tip.Trigger asChild>{link}</Tip.Trigger>
                        <Tip.Portal>
                          <Tip.Content className={styles.tip} side="right" sideOffset={12}>{localLabel(item.label)}</Tip.Content>
                        </Tip.Portal>
                      </Tip.Root>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </Tip.Provider>
      </>
    );
    if (isMobile) {
      return (
        <Dialog.Root open={mobileOpen} onOpenChange={(open) => { if (!open) onMobileClose?.(); }}>
          <Dialog.Portal>
            <Dialog.Overlay className={styles.overlay} />
            <Dialog.Content aria-describedby={undefined} className={cn(styles.rail, styles.drawer)}>
              <Dialog.Title className="sr-only">Landlord menu</Dialog.Title>
              {body}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }
    return (
      <aside className={cn(className, styles.rail)} data-compact={compact}>
        {body}
        <footer>
          <button onClick={toggleCollapse} aria-expanded={!collapsed}
            title={collapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}
            aria-label={collapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}>
            {collapsed ? <PanelLeftOpen /> : <><PanelLeftClose /> {copyText('navigation.collapseSidebar')}</>}
          </button>
        </footer>
      </aside>
    );
  }

  // ── Mobile drawer mode ──────────────────────────────────────────────
  if (isMobile) {
    return (
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-[100] flex w-[280px] max-w-[calc(100vw-2rem)] flex-col border-r border-sidebar-border bg-sidebar transition-[transform,visibility] duration-200 ease-out lg:hidden motion-reduce:transition-none',
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        )}
        role="dialog"
        aria-modal={mobileOpen ? 'true' : undefined}
        aria-label={`${roleLabel} navigation`}
      >
        {/* Mobile header with close */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-sidebar-primary text-sidebar-primary-foreground">
              <PropatiBoxLogo size="sm" variant="iconOnly" />
            </div>
            <span className="font-semibold text-sm text-sidebar-foreground">PropatiBox</span>
          </div>
          <button
            type="button"
            onClick={onMobileClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-sidebar-foreground/60 hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={copyText('navigation.closeMenu')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <SidebarBody
          navigation={nav}
          pathname={pathname}
          collapsed={false}
          onMobileClose={onMobileClose}
          roleLabel={roleLabel}
        />
      </aside>
    );
  }

  // ── Desktop persistent mode ─────────────────────────────────────────
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen min-h-0 w-[260px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:flex motion-reduce:transition-none',
        className === 'landlord-sidebar' && !collapsed && 'landlord-sidebar-expanded',
        className === 'landlord-sidebar' && collapsed && 'landlord-sidebar-collapsed',
        collapsed && 'w-[72px]',
        className
      )}
      role="navigation"
      aria-label={`${roleLabel} navigation`}
    >
      <SidebarBody
        navigation={nav}
        pathname={pathname}
        collapsed={collapsed}
        onMobileClose={onMobileClose}
        roleLabel={roleLabel}
      />

      {/* Collapse toggle */}
      <div className="shrink-0 border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={collapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}
          title={collapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}
          className={cn(
            'flex min-h-11 w-full items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm font-medium text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            collapsed && 'justify-center'
          )}
        >
          <Menu className={cn('h-4 w-4 shrink-0', collapsed && 'mx-auto')} />
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}

export default LandlordSidebar;
