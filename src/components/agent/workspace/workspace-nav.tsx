'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, Ellipsis } from 'lucide-react';
import styles from './agent.module.css';

export interface WorkspaceNavItem {
  label: string;
  href: string;
  count?: number;
}

/** The property layout persists on unit routes. Only one entity owns the page header. */
export function PropertyHeader({ children }: { children: React.ReactNode }) {
  const { unitId } = useParams();
  return unitId ? null : children;
}

export function SectionAction({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className: string;
}) {
  const pathname = usePathname();
  return pathname === href ? null : (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function SectionMenu({
  items,
  label,
  current,
  iconOnly,
}: {
  items: WorkspaceNavItem[];
  label: string;
  current?: string;
  iconOnly?: boolean;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        className={iconOnly ? styles.icon : styles.tab}
        aria-label={iconOnly ? label : undefined}
        data-active={Boolean(current)}
      >
        {iconOnly ? (
          <Ellipsis size={17} />
        ) : (
          <>
            {label}
            <ChevronDown size={15} />
          </>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className={styles.menu} align="end" sideOffset={6} collisionPadding={10}>
          {items.map(({ href, label: name, count }) => (
            <Menu.Item key={href} asChild>
              <Link href={href} aria-current={current === href ? 'page' : undefined}>
                {name}
                {count != null && <span className="ml-auto text-xs">{count}</span>}
              </Link>
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function WorkspaceNav({ items, label }: { items: WorkspaceNavItem[]; label: string }) {
  const copyText = useTranslations();

  const pathname = usePathname();
  // Keep the first two links visible at every width. The menu always names
  // the current section when it falls outside the visible set.
  return (
    <nav aria-label={label} className={styles.tabs}>
      {items.slice(0, 5).map(({ href, label: name, count }) => (
        <Link
          key={href}
          href={href}
          className={styles.tab}
          aria-current={pathname === href ? 'page' : undefined}
        >
          {name}
          {count != null && <span>{count}</span>}
        </Link>
      ))}
      {[2, 5].map((limit) => {
        const extra = items.slice(limit);
        const active = extra.find((item) => item.href === pathname);
        return (
          <div key={limit} className={limit === 2 ? styles.smallMenu : styles.wideMenu}>
            <SectionMenu items={extra} current={active?.href} label={active?.label ?? copyText('navigation.more')} />
          </div>
        );
      })}
    </nav>
  );
}
