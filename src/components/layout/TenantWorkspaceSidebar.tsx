'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tooltip from '@radix-ui/react-tooltip';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import type { NavItem, NavSection } from '@/lib/navigation';
import styles from './tenant-workspace.module.css';

type Props = {
  navigation: Array<NavSection | NavItem>;
  activeHref: string | null;
  mobileOpen: boolean;
  onMobileChange: (open: boolean) => void;
};

const storageKey = 'propati:tenant-sidebar-collapsed';

function MenuItem({ item, activeHref, compact, close }: {
  item: NavItem;
  activeHref: string | null;
  compact: boolean;
  close?: () => void;
}) {
  const childActive = item.children?.some((child) => child.href === activeHref);
  const [open, setOpen] = useState(false);
  const active = activeHref === item.href;
  useEffect(() => {
    if (childActive || (active && item.children)) setOpen(true);
  }, [active, childActive, item.children]);

  if (!item.href) return null;
  const link = (
    <Link href={item.href} onClick={close} className={styles.navLink}
      aria-label={item.label} aria-current={active ? 'page' : undefined}>
      {item.icon}
      {!compact && <span>{item.label}</span>}
    </Link>
  );

  if (compact) {
    return (
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content side="right" sideOffset={12} className={styles.tip}>
            {item.label}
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
              {child.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function SidebarContent({ navigation, activeHref, compact = false, toggle, close }:
  Pick<Props, 'navigation' | 'activeHref'> & { compact?: boolean; toggle?: () => void; close?: () => void }
) {
  const toggleLabel = compact ? 'Expand sidebar' : 'Collapse sidebar';
  return (
    <>
      <div className={styles.brandRow}>
        <Link href="/" aria-label="PropatiBox home" className={styles.brand} onClick={close}>
          <PropatiBoxLogo href={null} variant="iconOnly" size="md" />
          {!compact && <span>PropatiBox</span>}
        </Link>
        {toggle && (
          <button type="button" onClick={toggle} aria-label={toggleLabel} title={toggleLabel} aria-expanded={!compact}>
            {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        )}
        {close && <Dialog.Close aria-label="Close menu"><X size={20} /></Dialog.Close>}
      </div>
      <nav aria-label="Workspace navigation" className={styles.menu}>
        {navigation.map((section) => {
          const group = 'items' in section ? section : { title: '', items: [section] };
          const items = compact
            ? group.items.flatMap((item) => [item, ...(item.children ?? [])])
            : group.items;
          return (
            <div className={styles.group} key={group.title || group.items[0].label}>
              {!compact && group.title && <p>{group.title}</p>}
              {items.map((item) => (
                <MenuItem key={item.href} item={item} activeHref={activeHref} compact={compact} close={close} />
              ))}
            </div>
          );
        })}
      </nav>
    </>
  );
}

export default function TenantWorkspaceSidebar({ navigation, activeHref, mobileOpen, onMobileChange }: Props) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try { setCompact(localStorage.getItem(storageKey) === 'true'); } catch { /* Private browsing */ }
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) onMobileChange(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [mobileOpen, onMobileChange]);

  const toggle = () => {
    setCompact(!compact);
    try { localStorage.setItem(storageKey, String(!compact)); } catch { /* Preference stays in memory */ }
  };

  return (
    <>
      <aside className={styles.rail} aria-label="Tenant navigation" data-compact={compact}>
        <Tooltip.Provider delayDuration={200}>
          <SidebarContent navigation={navigation} activeHref={activeHref} compact={compact} toggle={toggle} />
        </Tooltip.Provider>
      </aside>
      <Dialog.Root open={mobileOpen} onOpenChange={onMobileChange}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content className={styles.drawer} aria-describedby={undefined}>
            <Dialog.Title className="sr-only">Tenant navigation</Dialog.Title>
            <SidebarContent navigation={navigation} activeHref={activeHref} close={() => onMobileChange(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
