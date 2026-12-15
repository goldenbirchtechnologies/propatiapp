'use client';

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { useEffect, useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getNavigationForRole } from '@/lib/navigation';
import type { NavItem, NavSection } from '@/lib/navigation';
import { getWorkspaceCommands } from '@/lib/workspace-navigation';

type CommandItem = {
  label: string;
  group: string;
  href: string;
  keywords?: string;
};

function flattenNavigation(navigation: Array<NavItem | NavSection>): CommandItem[] {
  const commands: CommandItem[] = [];

  const visit = (item: NavItem, group: string) => {
    if (item.href) {
      commands.push({ label: item.label, group, href: item.href });
    }
    item.children?.forEach((child) => visit(child, group));
  };

  navigation.forEach((entry) => {
    if ('items' in entry) {
      entry.items.forEach((item) => visit(item, entry.title));
    } else {
      visit(entry, 'Navigation');
    }
  });

  return commands;
}

function uniqueCommands(commands: CommandItem[]) {
  const seen = new Set<string>();
  return commands.filter((command) => {
    const key = `${command.label}:${command.href}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function CommandPalette({ userRole }: { userRole?: string }) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const router = useRouter();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);

  const commands = useMemo(() => {
    if (!userRole) return [];
    const navigationCommands = flattenNavigation(getNavigationForRole(userRole));
    const workspaceCommands = getWorkspaceCommands(userRole).map((command) => ({
      label: command.label,
      group: command.group,
      href: command.href,
    }));
    const tenantActions = userRole === 'tenant' ? [
      { label: 'Add payment method', href: '/dashboard/tenant/payments/methods/new', group: 'Payments', keywords: 'card bank' },
      { label: 'Edit profile', href: '/dashboard/tenant/profile?edit=1', group: 'Account' },
      { label: 'Notification preferences', href: '/dashboard/tenant/settings?section=notifications', group: 'Settings' },
    ] : [];
    return uniqueCommands([...navigationCommands, ...workspaceCommands, ...tenantActions]);
  }, [userRole]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return commands.filter(
      (item) =>
        !normalized ||
        [localLabel(item.label), localLabel(item.group)].join(" ").toLowerCase().includes(normalized) ||
        `${item.label} ${item.group} ${item.keywords || ''}`.toLowerCase().includes(normalized)
    );
  }, [commands, query, localLabel]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === 'Escape') setOpen(false);
    };

    const onOpenCommand = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string; userRole?: string }>).detail;
      if (detail?.userRole && detail.userRole !== userRole) return;
      setQuery(detail?.query || '');
      setOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('propati:open-command', onOpenCommand);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('propati:open-command', onOpenCommand);
    };
  }, [userRole]);

  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    if (open) document.getElementById(listId + '-' + selected)?.scrollIntoView({ block: 'nearest' });
  }, [open, selected, listId]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    setQuery('');
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:hidden"
        data-quick-navigation aria-label={copyText('navigation.openQuickNavigation')}
      >
        <Command className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="sr-only">{copyText('navigation.quickNavigate')}</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[120] flex items-start justify-center bg-black/35 px-4 pt-[12vh]"
          role="presentation"
          onMouseDown={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={copyText('navigation.quickNavigation')}
            className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-background shadow-md"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <input
                autoFocus
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={results[selected] ? listId + '-' + selected : undefined}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setSelected((value) => Math.min(value + 1, Math.max(results.length - 1, 0)));
                  }
                  if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setSelected((value) => Math.max(value - 1, 0));
                  }
                  if (event.key === 'Enter' && results[selected]) {
                    go(results[selected].href);
                  }
                }}
                placeholder={copyText('navigation.searchYourAccessiblePagesAndSections')}
                aria-label={copyText('navigation.searchAccessiblePages')}
                className="h-14 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={copyText('navigation.closeQuickNavigation')}
                className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div id={listId} className="max-h-[52vh] overflow-y-auto p-2" role="listbox" aria-label={copyText('navigation.matchingPages')}>
              {results.length ? (
                results.map((item, index) => (
                  <button
                    key={`${item.group}:${item.label}:${item.href}`}
                    type="button"
                    id={listId + '-' + index}
                    role="option"
                    aria-selected={index === selected}
                    onMouseEnter={() => setSelected(index)}
                    onClick={() => go(item.href)}
                    className={cn(
                      'flex min-h-11 w-full items-center justify-between gap-4 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                      index === selected
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground hover:bg-muted'
                    )}
                  >
                    <span className="truncate">{localLabel(item.label)}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{localLabel(item.group)}</span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  {copyText('navigation.noAccessiblePagesMatchThatSearch')}
                </p>
              )}
            </div>

            <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
              Use ↑ ↓ to move · Enter to open · Esc to close
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
