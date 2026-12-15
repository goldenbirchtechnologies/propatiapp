'use client';

import { useTranslations } from 'next-intl';
import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import GlobalSearch from './GlobalSearch';
import CommandPalette from './CommandPalette';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel, DropdownMenuCheckboxItem } from '@/components/ui/dropdown-menu';
import { Bell, BellRing, Building, Check, ChevronDown, ChevronLeft, ChevronUp, CreditCard, FileText, HelpCircle, Home, LayoutDashboard, LogOut, Mail, MapPin, Monitor, Moon, Search, Settings, Shield, Sun, User, Users } from 'lucide-react';
import { NotificationsBell } from '@/components/notifications/notifications-bell';
import { useTheme } from '@/components/providers/ThemeProvider';

interface TopbarProps {
  onMenuClick?: () => void;
  onSidebarCollapse?: () => void;
  sidebarCollapsed?: boolean;
  showSidebarToggle?: boolean;
  showMobileMenu?: boolean;
  userRole?: string;
  className?: string;
}



function PurposeSwitcher({ userRole }: { userRole?: string }) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();

  const purposes = [
    { value: 'rent', label: 'Rent', icon: <Home className="h-4 w-4" />, href: '/dashboard/tenant/search?purpose=rent' },
    { value: 'buy', label: 'Buy', icon: <Building className="h-4 w-4" />, href: '/dashboard/tenant/search?purpose=sale' },
    { value: 'short_let', label: 'Short Let', icon: <MapPin className="h-4 w-4" />, href: '/dashboard/tenant/search?purpose=short_let' },
    { value: 'share', label: 'Share', icon: <Users className="h-4 w-4" />, href: '/dashboard/tenant/search?purpose=share' },
  ];

  const currentPurpose = pathname?.includes('purpose=') ? pathname.split('purpose=')[1]?.split('&')[0] : 'rent';
  const current = purposes.find((p) => p.value === currentPurpose) || purposes[0];

  if (userRole !== 'tenant') return null;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="gap-2 hidden sm:flex items-center px-3 py-2 border-border bg-surface-elevated"
        >
          {current.icon}
          <span className="font-medium text-sm">{current.label}</span>
          <ChevronDown className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="flex items-center gap-2">
          <MapPin className="h-4 w-4" />
          Switch Purpose
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {purposes.map((purpose) => (
          <DropdownMenuItem
            key={purpose.value}
            onSelect={() => window.location.href = purpose.href}
            className={cn('flex items-center gap-2', pathname?.includes(purpose.value) && 'bg-accent/10 text-accent')}
            inset={false}
          >
            {purpose.icon}
            <span className="font-medium">{purpose.label}</span>
            {pathname?.includes(purpose.value) && <Check className="ml-auto h-4 w-4 text-accent" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThemeToggle() {
  const copyText = useTranslations();

  const { theme, resolvedTheme, setTheme } = useTheme();

  if (typeof document === 'undefined') return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="p-2 rounded-lg bg-surface-elevated text-foreground"
          aria-label={copyText('navigation.theme')}
        >
          {resolvedTheme === 'dark' ? (
            <Moon className="h-5 w-5" />
          ) : resolvedTheme === 'light' ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Monitor className="h-5 w-5" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>{copyText('navigation.appearance')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={theme === 'light'} onCheckedChange={() => setTheme('light')}>
          <Sun className="mr-2 h-4 w-4" />
          {copyText('navigation.light')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={theme === 'dark'} onCheckedChange={() => setTheme('dark')}>
          <Moon className="mr-2 h-4 w-4" />
          {copyText('navigation.dark')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={theme === 'system'} onCheckedChange={() => setTheme('system')}>
          <Monitor className="mr-2 h-4 w-4" />
          {copyText('navigation.system')}
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ userRole }: { userRole?: string }) {
  const copyText = useTranslations();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2.5 p-1.5 pl-2.5 rounded-full bg-surface-elevated border border-border hover:bg-muted/50 transition-colors outline-none">
        <span className="text-sm font-medium text-foreground max-w-[140px] truncate hidden sm:inline">
          {copyText('navigation.workspace')}
        </span>
        <div className="h-7 w-7 rounded-full flex items-center justify-center text-xs font-semibold ring-1 ring-border bg-primary text-primary-foreground">
          {(userRole || 'U').charAt(0).toUpperCase()}
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground mr-1 hidden sm:inline" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-2">
          <div>
            <p className="font-semibold text-sm truncate">{copyText('navigation.workspace')}</p>
            <p className="text-xs text-muted-foreground truncate">{copyText('navigation.accountMenu')}</p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={userRole === 'estate_manager' ? '/dashboard/estate-manager/profile' : `/dashboard/${userRole || 'tenant'}/profile`} className="cursor-pointer">
            {copyText('navigation.myProfile')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/api/auth/sign-out" className="cursor-pointer text-destructive">
            {copyText('navigation.signOut')}
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Topbar({
  onMenuClick,
  onSidebarCollapse,
  sidebarCollapsed = false,
  showSidebarToggle = true,
  showMobileMenu = true,
  userRole,
  className,
}: TopbarProps) {
  const copyText = useTranslations();

  const pathname = usePathname();

  return (
    <header className={cn('topbar', className)}>
      <div className="flex items-center gap-2">
        {showMobileMenu && onMenuClick && (
          <Button
            className="md:hidden p-2 rounded-lg bg-surface-elevated text-foreground"
            onClick={onMenuClick}
            aria-label={copyText('navigation.openMenu')}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </Button>
        )}
        {showSidebarToggle && onSidebarCollapse && (
          <button
            className="hidden md:flex p-2 rounded-lg bg-surface-elevated text-foreground"
            onClick={onSidebarCollapse}
            aria-label={sidebarCollapsed ? copyText('navigation.expandSidebar') : copyText('navigation.collapseSidebar')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {sidebarCollapsed ? (
                <>
                  <line x1="9" y1="18" x2="15" y2="12" />
                  <line x1="9" y1="6" x2="15" y2="12" />
                </>
              ) : (
                <>
                  <line x1="15" y1="18" x2="9" y2="12" />
                  <line x1="15" y1="6" x2="9" y2="12" />
                </>
              )}
            </svg>
          </button>
        )}
        <div className="hidden md:block w-px h-6 bg-border" />
        <Link href="/dashboard" className="flex items-center gap-2 px-2">
          <span className="text-xl font-heading font-bold text-accent">
            PropatiBox
          </span>
        </Link>
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-2">
        <GlobalSearch userRole={userRole} />
        <CommandPalette userRole={userRole} />
        <PurposeSwitcher userRole={userRole} />
        <NotificationsBell userRole={userRole} />
        <ThemeToggle />
            <UserMenu userRole={userRole} />
          </div>
        </header>
  );
}

export function TopbarMobile({
  onMenuClick,
  title,
  showBack = false,
  onBack,
  actions,
}: {
  onMenuClick?: () => void;
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  actions?: React.ReactNode;
}) {
  const copyText = useTranslations();

  return (
    <header className="topbar md:hidden">
      <div className="flex items-center gap-2">
        {showBack && onBack ? (
          <button
            className="p-2 rounded-lg bg-surface-elevated text-foreground"
            onClick={onBack}
            aria-label={copyText('navigation.goBack')}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : onMenuClick ? (
          <button
            className="p-2 rounded-lg bg-surface-elevated text-foreground"
            onClick={onMenuClick}
            aria-label={copyText('navigation.openMenu')}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        ) : null}
        {title && (
          <h1 className="font-heading font-semibold text-lg flex-1 text-foreground">
            {title}
          </h1>
        )}
      </div>
      <div className="flex items-center gap-2">
        {actions}
      </div>
    </header>
  );
}
