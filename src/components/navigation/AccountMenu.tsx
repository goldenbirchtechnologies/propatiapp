'use client';

import { useStaticLabel } from '@/i18n/labels';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { useClerk, useUser } from '@clerk/nextjs';
import { workspacePath } from '@/lib/workspace-selection';
import { Building2, ChevronDown, LogOut, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHeaderOverlay } from '@/components/layout/header-overlay-context';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { NavItem, NavSection } from '@/lib/navigation';

interface AccountMenuProps {
  navigation?: Array<NavItem | NavSection>;
  userRole?: string;
  userName?: string;
  userAvatar?: string;
}

interface AccountLink {
  label: string;
  href: string;
  icon?: ReactNode;
}

const roleLabels: Record<string, string> = {
  landlord: 'Landlord',
  tenant: 'Tenant',
  agent: 'Agent',
  estate_manager: 'Estate manager',
  admin: 'Admin',
  accountant: 'Accountant',
};

const primaryWorkspaceLabels: Record<string, RegExp> = {
  landlord: /^asset registry$/i,
  tenant: /^saved properties$/i,
  agent: /^assigned properties$/i,
  estate_manager: /^portfolio$/i,
  admin: /^users$/i,
  accountant: /^rent & payments$/i,
};

function flattenNavigation(navigation: Array<NavItem | NavSection>): NavItem[] {
  const items: NavItem[] = [];

  const visit = (item: NavItem) => {
    items.push(item);
    item.children?.forEach(visit);
  };

  navigation.forEach((entry) => {
    if ('items' in entry) entry.items.forEach(visit);
    else visit(entry);
  });

  return items;
}

function findLink(
  items: NavItem[],
  matcher: (item: NavItem) => boolean,
  fallbackLabel?: string
): AccountLink | null {
  const item = items.find((candidate) => candidate.href && matcher(candidate));
  if (!item?.href) return null;
  return { label: fallbackLabel ?? item.label, href: item.href, icon: item.icon };
}

function MenuIcon({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground [&>svg]:h-4 [&>svg]:w-4">
      {children}
    </span>
  );
}

export default function AccountMenu({
  navigation = [],
  userRole,
  userName,
  userAvatar,
}: AccountMenuProps) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const [localOpen, setLocalOpen] = useState(false);
  const { user } = useUser();
  const { signOut } = useClerk();
  const overlay = useHeaderOverlay('profile');
  const open = overlay.ctx ? overlay.isOpen : localOpen;

  const setOpen = (next: boolean) => {
    if (overlay.ctx) overlay.setOpen(next);
    setLocalOpen(next);
  };

  const clerkRole =
    typeof user?.publicMetadata?.role === 'string' ? user.publicMetadata.role : undefined;
  const role = (userRole || clerkRole || 'tenant').toLowerCase();
  const roleLabel = roleLabels[role] || 'Account';
  const displayName =
    userName?.trim() || user?.fullName || user?.firstName || 'Your account';
  const firstName = displayName.split(/\s+/)[0] || 'Account';
  const avatarUrl = userAvatar || user?.imageUrl;
  const onboardingComplete = user?.publicMetadata?.onboardingComplete === true;

  const links = useMemo(() => {
    const items = flattenNavigation(navigation);
    const dashboard =
      findLink(items, (item) => /^dashboard$/i.test(item.label), 'Dashboard') ?? {
        label: 'Dashboard',
        href: '/dashboard',
      };
    const messages = findLink(items, (item) => /^messages$/i.test(item.label));
    const primaryMatcher = primaryWorkspaceLabels[role];
    const primary = primaryMatcher
      ? findLink(items, (item) => primaryMatcher.test(item.label))
      : null;
    const profile = findLink(
      items,
      (item) => /^(my )?profile$/i.test(item.label) || /\/profile\/?$/.test(item.href || ''),
      'Profile'
    );
    const settings = findLink(
      items,
      (item) => /^settings$/i.test(item.label) || /\/settings\/?$/.test(item.href || ''),
      'Settings'
    );
    const verification = findLink(
      items,
      (item) =>
        /^verification( centre)?$/i.test(item.label) ||
        /\/verification\/?$/.test(item.href || ''),
      'Verification'
    );
    const onboarding = findLink(
      items,
      (item) => /^onboarding$/i.test(item.label),
      'Onboarding'
    );

    const uniqueByHref = (entries: Array<AccountLink | null>) => {
      const seen = new Set<string>();
      return entries.filter((entry): entry is AccountLink => {
        if (!entry || seen.has(entry.href)) return false;
        seen.add(entry.href);
        return true;
      });
    };

    return {
      workspace: uniqueByHref([dashboard, primary, messages]),
      account: uniqueByHref([profile, settings, verification]),
      onboarding,
    };
  }, [navigation, role]);

  const close = () => setOpen(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Open account menu for ${displayName}`}
          className="landlord-account-trigger inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-primary/10 text-primary">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <UserRound className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <span className="hidden max-w-28 truncate lg:block">{firstName}</span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-muted-foreground transition-transform duration-200',
              open && 'rotate-180'
            )}
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className="z-[60] w-72 max-w-[calc(100vw-2rem)] rounded-xl border-border bg-popover p-2 text-popover-foreground shadow-lg"
      >
        <div className="relative z-10 px-3 pb-3 pt-2">
          <div className="mb-2 flex items-center gap-2">
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary dark:text-[#4edea3]">
              {localLabel(roleLabel)}
            </span>
            <span className="text-[11px] text-muted-foreground">{copyText('navigation.workspace')}</span>
          </div>
          <p className="truncate text-sm font-semibold">{displayName}</p>
          {user?.primaryEmailAddress?.emailAddress && (
            <p className="truncate text-xs text-muted-foreground">
              {user.primaryEmailAddress.emailAddress}
            </p>
          )}
        </div>

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="my-0.5 cursor-pointer px-3 py-2.5">
          <a href={workspacePath} onClick={close}>
            <MenuIcon><Building2 aria-hidden /></MenuIcon>
            {copyText('workspaces.switch')}
          </a>
        </DropdownMenuItem>
        {links.workspace.map((item) => (
          <DropdownMenuItem key={item.href} asChild className="my-0.5 cursor-pointer px-3 py-2.5">
            <Link href={item.href} onClick={close}>
              <MenuIcon>{item.icon}</MenuIcon>
              {localLabel(item.label)}
            </Link>
          </DropdownMenuItem>
        ))}

        {links.account.length > 0 && (
          <>
            <DropdownMenuSeparator />
            {links.account.map((item) => (
              <DropdownMenuItem
                key={item.href}
                asChild
                className="my-0.5 cursor-pointer px-3 py-2.5"
              >
                <Link href={item.href} onClick={close}>
                  <MenuIcon>{item.icon}</MenuIcon>
                  {localLabel(item.label)}
                </Link>
              </DropdownMenuItem>
            ))}
          </>
        )}

        <DropdownMenuSeparator />
        {!onboardingComplete && links.onboarding && (
          <DropdownMenuItem asChild className="my-0.5 cursor-pointer px-3 py-2.5">
            <Link href={links.onboarding.href} onClick={close}>
              <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
              {copyText('dashboard.finishOnboarding')}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => void signOut({ redirectUrl: '/' })}
          className="my-0.5 cursor-pointer px-3 py-2.5 text-muted-foreground"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {copyText('navigation.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
