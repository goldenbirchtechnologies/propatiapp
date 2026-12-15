'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tooltip from '@radix-ui/react-tooltip';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import type { NavItem, NavSection } from '@/lib/navigation';
import styles from './tenant-workspace.module.css';

type Props = {
  role?: 'tenant' | 'agent' | 'landlord' | 'estate_manager';
  navigation: Array<NavSection | NavItem>;
  activeHref: string | null;
  mobileOpen: boolean;
  onMobileChange: (open: boolean) => void;
};

function MenuItem({ item, activeHref, compact, close, includeParent }: {
  item: NavItem;
  activeHref: string | null;
  includeParent: boolean;
  compact: boolean;
  close?: () => void;
}) {
  const localLabel = useStaticLabel();

  const childActive = item.children?.some((child) => child.href === activeHref);
  const [open, setOpen] = useState(false);
  const active = activeHref === item.href;
  useEffect(() => {
    if (childActive || (active && item.children)) setOpen(true);
  }, [active, childActive, item.children]);

  if (!item.href) return null;
  const link = (
    <Link href={item.href} onClick={close} className={styles.navLink}
      aria-label={localLabel(item.label)} aria-current={active ? 'page' : undefined}>
      {item.icon}
      {!compact && <span>{localLabel(item.label)}</span>}
    </Link>
  );

  if (compact && item.children?.length && (includeParent || item.children.some(child => !child.icon))) {
    return (
      <Dropdown.Root>
        <Dropdown.Trigger aria-label={localLabel(item.label)} title={localLabel(item.label)} className={styles.navLink}
          data-active={active || childActive}>
          {item.icon}
        </Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Content side="right" sideOffset={10} className={styles.flyout} collisionPadding={8}>
            <Dropdown.Label>{localLabel(item.label)}</Dropdown.Label>
            {(includeParent ? [item, ...item.children] : item.children).map((child) => (
              <Dropdown.Item key={child.href} asChild>
                <Link href={child.href!} aria-current={child.href === activeHref ? 'page' : undefined}>
                  {localLabel(child.label)}
                </Link>
              </Dropdown.Item>
            ))}
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
    );
  }

  if (compact) {
    return (
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content side="right" sideOffset={12} className={styles.tip}>
            {localLabel(item.label)}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    );
  }

  return (
    <div>
      <div className={styles.navRow} data-current={active || childActive}>
        {link}
        {item.children && (
          <button type="button" aria-expanded={open} aria-label={`${item.label} options`}
            onClick={() => setOpen(!open)}>
            <ChevronDown size={15} />
          </button>
        )}
      </div>
      {open && item.children && (
        <div className={styles.subMenu}>
          {item.children.map((child) => (
            <Link key={child.href} href={child.href!} onClick={close}
              aria-current={child.href === activeHref ? 'page' : undefined}>
              {localLabel(child.label)}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function SidebarContent({ role, navigation, activeHref, compact = false, toggle, close }:
  Pick<Props, 'role' | 'navigation' | 'activeHref'> & { compact?: boolean; toggle?: () => void; close?: () => void }
) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const toggleLabel = compact ? 'Expand sidebar' : 'Collapse sidebar';
  return (
    <>
      <div className={styles.brandRow}>
        <Link href="/" aria-label={copyText('navigation.propatiboxHome')} className={styles.brand} onClick={close}>
          <PropatiBoxLogo href={null} variant="iconOnly" size="md" />
          {!compact && <span>PropatiBox</span>}
        </Link>
        {toggle && (
          <button type="button" onClick={toggle} aria-label={localLabel(toggleLabel)} title={localLabel(toggleLabel)} aria-expanded={!compact}>
            {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        )}
        {close && <Dialog.Close aria-label={copyText('navigation.closeMenu')}><X size={20} /></Dialog.Close>}
      </div>
      {close && <div className="px-4"><LocaleSwitcher /></div>}
      <nav aria-label={copyText('navigation.workspaceNavigation')} className={styles.menu} data-role={role}>
        {navigation.map((section) => {
          const group = 'items' in section ? section : { title: '', items: [section] };
          const items = group.items;
          return (
            <div className={styles.group} key={group.title || group.items[0].label}>
              {!compact && group.title && <p>{localLabel(group.title)}</p>}
              {items.map((item) => (
                <MenuItem includeParent={role !== 'agent'} key={item.href} item={item} activeHref={activeHref} compact={compact} close={close} />
              ))}
            </div>
          );
        })}
      </nav>
    </>
  );
}

export default function TenantWorkspaceSidebar({ role = 'tenant', navigation, activeHref, mobileOpen, onMobileChange }: Props) {
  const localLabel = useStaticLabel();

  const label = {
    landlord: 'Landlord navigation',
    agent: 'Agent navigation',
    tenant: 'Tenant navigation',
    estate_manager: 'Estate manager navigation',
  }[role];
  const storageKey = `propati:${role}-sidebar-collapsed`;
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try { setCompact(localStorage.getItem(storageKey) === 'true'); } catch { /* Private browsing */ }
  }, [storageKey]);
  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) onMobileChange(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [mobileOpen, onMobileChange]);

  useEffect(() => {
    if (role === 'agent') return;
    const frame = requestAnimationFrame(() => {
      const menu = document.querySelector((mobileOpen ? '[role="dialog"]' : 'aside') + ' nav[data-role="' + role + '"]');
      menu?.querySelector('[aria-current], [data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [role, activeHref, compact, mobileOpen]);

  const toggle = () => {
    setCompact(!compact);
    try { localStorage.setItem(storageKey, String(!compact)); } catch { /* Preference stays in memory */ }
  };

  return (
    <>
      <aside className={styles.rail} aria-label={localLabel(label)} data-compact={compact}>
        <Tooltip.Provider delayDuration={200}>
          <SidebarContent role={role} navigation={navigation} activeHref={activeHref} compact={compact} toggle={toggle} />
        </Tooltip.Provider>
      </aside>
      <Dialog.Root open={mobileOpen} onOpenChange={onMobileChange}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content className={styles.drawer} aria-describedby={undefined}>
            <Dialog.Title className="sr-only">{localLabel(label)}</Dialog.Title>
            <SidebarContent role={role} navigation={navigation} activeHref={activeHref} close={() => onMobileChange(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
