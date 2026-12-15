'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Home, Menu, X } from 'lucide-react';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import { useIsMobile } from '@/components/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { getActiveNavHref } from '@/lib/navigation';
import type { NavItem, NavSection } from '@/lib/navigation';

interface TenantSidebarProps {
  navigation: Array<NavItem | NavSection>;
  pathname: string | null;
  mobileOpen: boolean;
  onMobileClose: () => void;
  roleLabel?: string;
}

function sectionId(title: string) {
  return `tenant-nav-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const localLabel = useStaticLabel();

  return (
    <div className="group relative">
      <Link
        href={item.href || '#'}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        title={collapsed ? item.label : undefined}
        onClick={onNavigate}
        className={cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
          active
            ? 'bg-emerald-50 text-emerald-900 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20'
            : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground',
          collapsed && 'justify-center px-2'
        )}
      >
        <span
          className={cn(
            'shrink-0',
            active && 'text-emerald-700 dark:text-emerald-300',
            collapsed && 'mx-auto'
          )}
        >
          {item.icon || <Home className="h-4 w-4" />}
        </span>
        {!collapsed && <span className="truncate">{localLabel(item.label)}</span>}
      </Link>
      {collapsed && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-md border border-sidebar-border bg-sidebar px-2.5 py-1.5 text-xs font-medium text-sidebar-foreground opacity-0 shadow-md transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100"
        >
          {localLabel(item.label)}
        </span>
      )}
    </div>
  );
}

function SidebarBody({
  navigation,
  activeHref,
  collapsed,
  openSections,
  onSectionToggle,
  onMobileClose,
}: {
  navigation: Array<NavItem | NavSection>;
  activeHref: string | null;
  collapsed: boolean;
  openSections: Record<string, boolean>;
  onSectionToggle: (title: string) => void;
  onMobileClose: () => void;
}) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const itemIsActive = (item: NavItem) =>
    item.href === activeHref || !!item.children?.some((child) => child.href === activeHref);

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label={copyText('navigation.workspaceNavigation')}>
      <div className="space-y-0.5">
        {navigation.map((entry) => {
          if (!('items' in entry)) {
            return (
              <NavLink
                key={entry.href || entry.label}
                item={entry}
                active={itemIsActive(entry)}
                collapsed={collapsed}
                onNavigate={onMobileClose}
              />
            );
          }

          const section = entry as NavSection;
          const sectionActive = section.items.some(itemIsActive);
          const open = !collapsed && !!openSections[section.title];

          return (
            <div key={section.title} className="pt-2">
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => onSectionToggle(section.title)}
                  aria-expanded={open}
                  aria-controls={sectionId(section.title)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                    sectionActive
                      ? 'bg-zinc-100 text-zinc-900 dark:bg-white/[0.06] dark:text-white'
                      : 'text-sidebar-foreground/50 hover:text-sidebar-foreground/80'
                  )}
                >
                  {open ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{localLabel(section.title)}</span>
                </button>
              )}
              {(open || collapsed) && (
                <div
                  id={sectionId(section.title)}
                  className={cn('mt-1 space-y-0.5', collapsed ? '' : 'ml-3 border-l border-sidebar-border pl-2')}
                >
                  {section.items.map((item) => (
                    <NavLink
                      key={item.href || `${section.title}-${item.label}`}
                      item={item}
                      active={itemIsActive(item)}
                      collapsed={collapsed}
                      onNavigate={onMobileClose}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}

export function TenantSidebar({
  navigation,
  pathname,
  mobileOpen,
  onMobileClose,
  roleLabel = 'Tenant',
}: TenantSidebarProps) {
  const copyText = useTranslations();

  const isMobile = useIsMobile(1024);
  const [collapsed, setCollapsed] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
 const initialHref = getActiveNavHref(navigation, pathname);
 const activeSection = navigation.find(
 (entry) => 'items' in entry && entry.items.some((item) => item.href === initialHref)
 );
 return activeSection && 'items' in activeSection ? { [activeSection.title]: true } : {};
 });

  useEffect(() => {
    const storageKey = `propati:${roleLabel.toLowerCase().replace(/\s+/g, '-')}-sidebar-collapsed`;
    const stored = window.localStorage.getItem(storageKey);
    if (stored === 'true') setCollapsed(true);
  }, [roleLabel]);

  useEffect(() => {
    const storageKey = `propati:${roleLabel.toLowerCase().replace(/\s+/g, '-')}-sidebar-collapsed`;
    window.localStorage.setItem(storageKey, String(collapsed));
  }, [collapsed, roleLabel]);

  const activeHref = useMemo(
    () => getActiveNavHref(navigation, pathname),
    [navigation, pathname]
  );

  useEffect(() => {
    if (!activeHref) return;
    const activeSection = navigation.find(
      (entry) => 'items' in entry && entry.items.some((item) => item.href === activeHref)
    );
    if (activeSection && 'items' in activeSection) {
      setOpenSections((prev) => ({ ...prev, [activeSection.title]: true }));
    }
  }, [activeHref, navigation]);

  const toggleSection = useCallback((title: string) => {
    setOpenSections((prev) => ({ ...prev, [title]: !prev[title] }));
  }, []);

  const sidebarBody = (
    <SidebarBody
      navigation={navigation}
      activeHref={activeHref}
      collapsed={collapsed}
      openSections={openSections}
      onSectionToggle={toggleSection}
      onMobileClose={onMobileClose}
    />
  );

  if (isMobile) {
    return (
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-[100] flex w-64 flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-300 ease-in-out lg:hidden',
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        )}
        role="navigation"
        aria-label={copyText('workflow.navigation', { value: roleLabel })}
        aria-hidden={!mobileOpen}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
          <div className="flex items-center gap-2">
            <PropatiBoxLogo size="sm" variant="iconOnly" />
            <span className="text-sm font-semibold text-sidebar-foreground">PropatiBox</span>
          </div>
          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-lg p-1.5 text-sidebar-foreground/60 hover:bg-sidebar-accent"
            aria-label={copyText('navigation.closeMenu')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {sidebarBody}
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-in-out lg:flex',
        collapsed && 'w-[68px]'
      )}
      role="navigation"
        aria-label={copyText('workflow.navigation', { value: roleLabel })}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
        <div className={cn('flex items-center gap-2', collapsed && 'mx-auto')}>
          <PropatiBoxLogo size="sm" variant="iconOnly" />
          {!collapsed && (
            <span className="text-sm font-semibold text-sidebar-foreground">PropatiBox</span>
          )}
        </div>
        {!collapsed && (
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            {roleLabel}
          </span>
        )}
      </div>

      {sidebarBody}

      <div className="shrink-0 border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}
          aria-expanded={!collapsed}
          title={collapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm font-medium text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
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

export default TenantSidebar;
