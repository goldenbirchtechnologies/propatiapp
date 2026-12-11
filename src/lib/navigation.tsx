import React from 'react';
import {
  Home, Building2, DollarSign, FileText, MessageSquare,
  ShieldCheck, User, Search, Wrench, Receipt, ChartNoAxesCombined,
  Users, Gavel, Cog, Briefcase, AlertTriangle,
  CalendarDays, Zap, Bell, Mail,
  Landmark, CircleDollarSign, Wallet, KeyRound, FileCheck2, BookOpen,
  Heart, LifeBuoy, Megaphone, UserCheck, Layers3
} from 'lucide-react';

export interface NavItem {
  label: string;
  href?: string;
  icon?: React.ReactNode;
  children?: NavItem[];
  badge?: string | number;
  badgeVariant?: 'default' | 'success' | 'warning' | 'destructive';
  disabled?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const LANDLORD_NAVIGATION: Array<NavItem | NavSection> = [
  {
    title: 'Main',
    items: [
      { label: 'Dashboard', href: '/dashboard/landlord', icon: <Home className="h-5 w-5" /> },
      { label: 'My Properties', href: '/dashboard/landlord/properties', icon: <Building2 className="h-5 w-5" /> },
      { label: 'Tenants', href: '/dashboard/landlord/tenants', icon: <Users className="h-5 w-5" /> },
      { label: 'Agents', href: '/dashboard/landlord/agents', icon: <UserCheck className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Property management',
    items: [
      { label: 'Rental Management', href: '/dashboard/landlord/rents', icon: <KeyRound className="h-5 w-5" /> },
      { label: 'Shortlet Management', href: '/dashboard/landlord/short-let', icon: <CalendarDays className="h-5 w-5" /> },
      { label: 'Property Operations', href: '/dashboard/landlord/maintenance', icon: <Wrench className="h-5 w-5" /> },
      { label: 'Agreements & Documents', href: '/dashboard/landlord/agreements', icon: <FileCheck2 className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Financial management',
    items: [
      { label: 'Finance', href: '/dashboard/landlord/financials', icon: <Wallet className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Communication',
    items: [
      { label: 'Messages', href: '/dashboard/landlord/messages', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Account / Profile', href: '/dashboard/landlord/profile', icon: <User className="h-5 w-5" /> },
      { label: 'Help & support', href: '/support', icon: <LifeBuoy className="h-5 w-5" /> },
    ],
  },
];

export const TENANT_NAVIGATION: Array<NavItem | NavSection> = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard/tenant', icon: <Home className="h-5 w-5" /> },
    ],
  },
  {
    title: 'My Tenancy',
    items: [
      { label: 'My Agreements', href: '/dashboard/tenant/agreements', icon: <FileText className="h-5 w-5" /> },
      { label: 'Applications', href: '/dashboard/tenant/applications', icon: <Briefcase className="h-5 w-5" /> },
      { label: 'Shortlet reservations', href: '/dashboard/tenant/reservations', icon: <CalendarDays className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Financial Management',
    items: [
      { label: 'Rent & Payments', href: '/dashboard/tenant/payments', icon: <DollarSign className="h-5 w-5" /> },
      { label: 'Overdue Payments', href: '/dashboard/tenant/payments/overdue', icon: <AlertTriangle className="h-5 w-5" /> },
      { label: 'Auto-Pay', href: '/dashboard/tenant/payments/auto-pay', icon: <Zap className="h-5 w-5" /> },
      { label: 'Statements', href: '/dashboard/tenant/payments/statements', icon: <FileText className="h-5 w-5" /> },
      { label: 'Receipts', href: '/dashboard/tenant/receipts', icon: <Receipt className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Property Services',
    items: [
      { label: 'Maintenance', href: '/dashboard/tenant/maintenance', icon: <Wrench className="h-5 w-5" /> },
      { label: 'Emergency Assistance', href: '/dashboard/tenant/maintenance/emergency', icon: <AlertTriangle className="h-5 w-5" /> },
      { label: 'Maintenance Protocol', href: '/dashboard/tenant/maintenance/protocol', icon: <BookOpen className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Communication',
    items: [
      { label: 'Messages', href: '/dashboard/tenant/messages', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Account management',
    items: [
      { label: 'My Profile', href: '/dashboard/tenant/profile', icon: <User className="h-5 w-5" /> },
      { label: 'Verification centre', href: '/dashboard/tenant/verification', icon: <ShieldCheck className="h-5 w-5" /> },
      { label: 'Wallet', href: '/dashboard/tenant/wallet', icon: <Wallet className="h-5 w-5" /> },
      { label: 'Payment methods', href: '/dashboard/tenant/payments/methods', icon: <Landmark className="h-5 w-5" /> },
      { label: 'My documents', href: '/dashboard/tenant/documents', icon: <FileCheck2 className="h-5 w-5" /> },
      { label: 'Notifications', href: '/dashboard/tenant/notifications', icon: <Bell className="h-5 w-5" /> },
      { label: 'Settings', href: '/dashboard/tenant/settings', icon: <Cog className="h-5 w-5" /> },
      { label: 'Help & support', href: '/support', icon: <LifeBuoy className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Discover',
    items: [
      { label: 'Saved Properties', href: '/dashboard/tenant/saved', icon: <Heart className="h-5 w-5" /> },
      { label: 'Search', href: '/dashboard/tenant/search', icon: <Search className="h-5 w-5" /> },
      { label: 'Screening', href: '/dashboard/tenant/screening', icon: <ShieldCheck className="h-5 w-5" /> },
    ],
  },
];

export const TENANT_MOBILE_NAV_HREFS = [
  '/dashboard/tenant',
  '/dashboard/tenant/payments',
  '/dashboard/tenant/agreements',
  '/dashboard/tenant/maintenance',
];

export function getActiveNavHref(
  navigation: Array<NavItem | NavSection>,
  pathname: string | null
): string | null {
  if (!pathname) return null;
  let active: string | null = null;

  const consider = (item: NavItem) => {
    const href = item.href;
    if (!href || (pathname !== href && !pathname.startsWith(`${href}/`))) return;
    if (active === null || href.length > active.length) active = href;
    item.children?.forEach(consider);
  };

  navigation.forEach((entry) => {
    if ('items' in entry) entry.items.forEach(consider);
    else consider(entry);
  });

  return active;
}

export const AGENT_NAVIGATION: Array<NavItem | NavSection> = [
  {
    title: 'Main',
    items: [
      { label: 'Dashboard', href: '/dashboard/agent', icon: <Home className="h-5 w-5" /> },
      { label: 'Assigned properties', href: '/dashboard/agent/properties', icon: <Building2 className="h-5 w-5" /> },
      { label: 'Calendar & viewings', href: '/dashboard/agent/schedule', icon: <CalendarDays className="h-5 w-5" /> },
      { label: 'Invitations', href: '/dashboard/agent/invites', icon: <Mail className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Business management',
    items: [
      {
        label: 'Marketing',
        href: '/dashboard/agent/listings',
        icon: <Megaphone className="h-5 w-5" />,
        children: [
          { label: 'My listings', href: '/dashboard/agent/listings' },
          { label: 'Marketplace', href: '/dashboard/agent/market' },
          { label: 'Listing analytics', href: '/dashboard/agent/analytics' },
        ],
      },
      {
        label: 'Clients & deals',
        href: '/dashboard/agent/clients',
        icon: <Users className="h-5 w-5" />,
        children: [
          { label: 'Clients', href: '/dashboard/agent/clients' },
          { label: 'Leads & enquiries', href: '/dashboard/agent/leads' },
          { label: 'Applications', href: '/dashboard/agent/applications' },
          { label: 'Pipelines', href: '/dashboard/agent/pipeline' },
          { label: 'All deals', href: '/dashboard/agent/deals' },
          { label: 'Agreements', href: '/dashboard/agent/agreements' },
        ],
      },
      {
        label: 'Property operations',
        href: '/dashboard/agent/maintenance',
        icon: <ShieldCheck className="h-5 w-5" />,
        children: [
          { label: 'Maintenance', href: '/dashboard/agent/maintenance' },
          { label: 'Turnover tasks', href: '/dashboard/agent/turnover' },
          { label: 'Inspections', href: '/dashboard/agent/inspections' },
          { label: 'Documents', href: '/dashboard/agent/documents' },
          { label: 'Rent collection', href: '/dashboard/agent/collections' },
        ],
      },
      {
        label: 'Shortlet management',
        href: '/dashboard/agent/short-let',
        icon: <CalendarDays className="h-5 w-5" />,
        children: [
          { label: 'Overview', href: '/dashboard/agent/short-let' },
          { label: 'Reservations', href: '/dashboard/agent/short-let/reservations' },
          { label: 'Availability', href: '/dashboard/agent/short-let/calendar' },
          { label: 'Guests', href: '/dashboard/agent/short-let/guests' },
          { label: 'Payments & earnings', href: '/dashboard/agent/earnings/short-let' },
        ],
      },
    ],
  },
  {
    title: 'Financials',
    items: [
      {
        label: 'Finance',
        href: '/dashboard/agent/commissions',
        icon: <Wallet className="h-5 w-5" />,
        children: [
          { label: 'Overview', href: '/dashboard/agent/commissions' },
          { label: 'Commission ledger', href: '/dashboard/agent/commission-ledger' },
          { label: 'Withdrawals', href: '/dashboard/agent/withdrawals' },
          { label: 'Invoices', href: '/dashboard/agent/invoices' },
          { label: 'Statements', href: '/dashboard/agent/statements' },
          { label: 'Payment records', href: '/dashboard/agent/payments' },
        ],
      },
    ],
  },
  {
    title: 'Communication',
    items: [
      { label: 'Messages', href: '/dashboard/agent/messages', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      {
        label: 'Account',
        href: '/dashboard/agent/profile',
        icon: <User className="h-5 w-5" />,
        children: [
          { label: 'Profile', href: '/dashboard/agent/profile' },
          { label: 'Verification', href: '/dashboard/agent/verifications' },
          { label: 'Reputation & reviews', href: '/dashboard/agent/reputation' },
          { label: 'Onboarding', href: '/dashboard/agent/onboarding' },
        ],
      },
      { label: 'Help & support', href: '/support', icon: <LifeBuoy className="h-5 w-5" /> },
    ],
  },
];

export const ADMIN_NAVIGATION: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard/admin', icon: <ChartNoAxesCombined className="h-5 w-5" /> },
  { label: 'Users', href: '/dashboard/admin/users', icon: <Users className="h-5 w-5" /> },
  { label: 'Agreements', href: '/dashboard/admin/agreements', icon: <FileText className="h-5 w-5" /> },
  { label: 'Rent & Payments', href: '/dashboard/admin/payments', icon: <Receipt className="h-5 w-5" /> },
  { label: 'Disputes', href: '/dashboard/admin/disputes', icon: <Gavel className="h-5 w-5" /> },
  { label: 'Properties', href: '/dashboard/admin/properties', icon: <Building2 className="h-5 w-5" /> },
  { label: 'Due diligence', href: '/dashboard/admin/due-diligence', icon: <ShieldCheck className="h-5 w-5" /> },
  { label: 'Reports', href: '/dashboard/admin/reports', icon: <FileText className="h-5 w-5" /> },
  { label: 'Revenue', href: '/dashboard/admin/revenue', icon: <DollarSign className="h-5 w-5" /> },
  { label: 'Settings', href: '/dashboard/admin/settings', icon: <Cog className="h-5 w-5" /> },
  { label: 'MFA Settings', href: '/dashboard/admin/settings/mfa', icon: <ShieldCheck className="h-5 w-5" /> },
  { label: 'Support operations', href: '/dashboard/admin/support', icon: <LifeBuoy className="h-5 w-5" /> },
  { label: 'Withdrawals', href: '/dashboard/admin/transactions/withdrawals', icon: <CircleDollarSign className="h-5 w-5" /> },
  { label: 'My Profile', href: '/dashboard/admin/profile', icon: <User className="h-5 w-5" /> },
];

export const ACCOUNTANT_NAVIGATION: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard/accountant', icon: <ChartNoAxesCombined className="h-5 w-5" /> },
  { label: 'Rent & Payments', href: '/dashboard/accountant/payments', icon: <DollarSign className="h-5 w-5" /> },
  { label: 'Reports', href: '/dashboard/accountant/reports', icon: <FileText className="h-5 w-5" /> },
  { label: 'Messages', href: '/dashboard/accountant/messages', icon: <MessageSquare className="h-5 w-5" /> },
  { label: 'My Profile', href: '/dashboard/accountant/profile', icon: <User className="h-5 w-5" /> },
];

export const ESTATE_MANAGER_NAVIGATION: Array<NavItem | NavSection> = [
  {
    title: 'Main',
    items: [
      { label: 'Dashboard', href: '/dashboard/estate-manager', icon: <Home className="h-5 w-5" /> },
      { label: 'Shortlets', href: '/dashboard/estate-manager/shortlets', icon: <CalendarDays className="h-5 w-5" />,
        children: [
          { label: 'Shortlet overview', href: '/dashboard/estate-manager/shortlets' },
          { label: 'Properties & units', href: '/dashboard/estate-manager/shortlets/properties' },
          { label: 'Reservations', href: '/dashboard/estate-manager/shortlets/reservations' },
          { label: 'Availability calendar', href: '/dashboard/estate-manager/shortlets/calendar' },
          { label: 'Guests', href: '/dashboard/estate-manager/shortlets/guests' },
          { label: 'Daily operations', href: '/dashboard/estate-manager/shortlets/operations' },
          { label: 'Housekeeping', href: '/dashboard/estate-manager/shortlets/housekeeping' },
          { label: 'Inspections', href: '/dashboard/estate-manager/shortlets/inspections' },
          { label: 'Pricing & policies', href: '/dashboard/estate-manager/shortlets/pricing' },
          { label: 'Payments & transactions', href: '/dashboard/estate-manager/shortlets/payments' },
          { label: 'Expenses', href: '/dashboard/estate-manager/shortlets/expenses' },
          { label: 'Reports', href: '/dashboard/estate-manager/shortlets/reports' },
          { label: 'Settings', href: '/dashboard/estate-manager/shortlets/settings' },
        ],
      },
      { label: 'Portfolio', href: '/dashboard/estate-manager/portfolio', icon: <Building2 className="h-5 w-5" />,
        children: [
          { label: 'Buildings', href: '/dashboard/estate-manager/portfolio?tab=buildings' },
          { label: 'Units & Spaces', href: '/dashboard/estate-manager/portfolio?tab=units' },
          { label: 'Listings', href: '/dashboard/estate-manager/portfolio?tab=listings' },
        ],
      },
      { label: 'Tenants', href: '/dashboard/estate-manager/tenants', icon: <Users className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Estate operations',
    items: [
      { label: 'Facility Management', href: '/dashboard/estate-manager/utilities', icon: <Zap className="h-5 w-5" /> },
      { label: 'Maintenance', href: '/dashboard/estate-manager/maintenance', icon: <Wrench className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Administration',
    items: [
      { label: 'Staff & Vendors', href: '/dashboard/estate-manager/invite-property-manager', icon: <UserCheck className="h-5 w-5" /> },
      { label: 'Agreements & Documents', href: '/dashboard/estate-manager/agreements', icon: <FileCheck2 className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Financial management',
    items: [
      { label: 'Estate Finance', href: '/dashboard/estate-manager/financials', icon: <Wallet className="h-5 w-5" /> },
      { label: 'Reports', href: '/dashboard/estate-manager/reports', icon: <ChartNoAxesCombined className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Communication',
    items: [
      { label: 'Messages', href: '/dashboard/estate-manager/messages', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Account & Settings', href: '/dashboard/estate-manager/profile', icon: <Cog className="h-5 w-5" /> },
      { label: 'Business verification', href: '/dashboard/estate-manager/onboarding', icon: <ShieldCheck className="h-5 w-5" /> },
      { label: 'Help & support', href: '/support', icon: <LifeBuoy className="h-5 w-5" /> },
    ],
  },
];

/**
 * Get navigation items based on user role
 */
export function getNavigationForRole(role: string): Array<NavItem | NavSection> {
  switch (role.toLowerCase()) {
    case 'landlord':
      return LANDLORD_NAVIGATION;
    case 'tenant':
      return TENANT_NAVIGATION;
    case 'agent':
      return AGENT_NAVIGATION;
    case 'admin':
      return ADMIN_NAVIGATION;
    case 'estate_manager':
      return ESTATE_MANAGER_NAVIGATION;
    case 'accountant':
      return ACCOUNTANT_NAVIGATION;
    default:
      return TENANT_NAVIGATION;
  }
}


