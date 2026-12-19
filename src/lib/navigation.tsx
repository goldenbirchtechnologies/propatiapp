import { getWorkspaceTabs } from './workspace-navigation';
import React from 'react';
import {
  Home, Building2, DollarSign, FileText, MessageSquare,
  ShieldCheck, User, Search, Wrench, Receipt, ChartNoAxesCombined,
  Users, Gavel, Cog, Briefcase, AlertTriangle,
  CalendarDays, Zap, Bell, Mail, RefreshCw,
  Landmark, CircleDollarSign, Wallet, KeyRound, FileCheck2, BookOpen,
  Heart, LifeBuoy, Megaphone, UserCheck, Plus, LockKeyhole
} from 'lucide-react';

export interface NavItem {
  label: string;
  mobileLabel?: string;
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

function landlordLink(label: string, path: string, icon: React.ReactNode, mobileLabel?: string): NavItem {
  const href = '/dashboard/landlord' + path;
  const children: NavItem[] = getWorkspaceTabs('landlord', href).tabs
    .filter(tab => tab.href !== href)
    .map(({ label, href }) => ({ label, href }));
  if (path === '/profile') children.push({ label: 'Notifications', href: '/dashboard/landlord/notifications' });
  return { label, href, icon, mobileLabel, children: children.length ? children : undefined };
}

export const LANDLORD_NAVIGATION: NavSection[] = [
  {
    title: 'Workspace',
    items: [
      landlordLink('Dashboard', '', <Home />, 'Home'),
      landlordLink('My properties', '/properties', <Building2 />, 'Properties'),
      landlordLink('Tenants', '/tenants', <Users />, 'Tenants'),
      landlordLink('Messages', '/messages', <MessageSquare />, 'Messages'),
    ],
  },
  {
    title: 'Property management',
    items: [
      landlordLink('Rent & leases', '/rents', <KeyRound />),
      landlordLink('Short lets', '/short-let', <CalendarDays />),
      landlordLink('Agents', '/agents', <UserCheck />),
      landlordLink('Inspections', '/inspections', <CalendarDays />),
      landlordLink('Maintenance', '/maintenance', <Wrench />),
    ],
  },
  {
    title: 'Money & documents',
    items: [
      landlordLink('Finance', '/financials', <Wallet />),
      landlordLink('Agreements', '/agreements', <FileCheck2 />),
    ],
  },
  {
    title: 'Account',
    items: [
      landlordLink('My profile', '/profile', <User />),
      { label: 'Verification centre', href: '/dashboard/verification', icon: <ShieldCheck /> },
      { label: 'Help & support', href: '/support', icon: <LifeBuoy /> },
    ],
  },
];

export const TENANT_NAVIGATION: Array<NavItem | NavSection> = [
  {
    title: 'Workspace',
    items: [
      { label: 'Dashboard', mobileLabel: 'Home', href: '/dashboard/tenant', icon: <Home className="h-5 w-5" /> },
      { label: 'Search properties', href: '/dashboard/tenant/search', icon: <Search className="h-5 w-5" /> },
      { label: 'Saved properties', href: '/dashboard/tenant/saved', icon: <Heart className="h-5 w-5" /> },
      { label: 'Messages', href: '/dashboard/tenant/messages', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
  {
    title: 'My tenancy',
    items: [
      { label: 'Applications', href: '/dashboard/tenant/applications', icon: <Briefcase className="h-5 w-5" /> },
      { label: 'My agreements', mobileLabel: 'Agreements', href: '/dashboard/tenant/agreements', icon: <FileText className="h-5 w-5" /> },
      { label: 'Reservations', href: '/dashboard/tenant/reservations', icon: <CalendarDays className="h-5 w-5" /> },
      {
        label: 'Rent & payments', mobileLabel: 'Payments', href: '/dashboard/tenant/payments', icon: <Landmark className="h-5 w-5" />,
        children: [
          { label: 'Overdue payments', href: '/dashboard/tenant/payments/overdue', icon: <AlertTriangle /> },
          { label: 'Auto-pay', href: '/dashboard/tenant/payments/auto-pay', icon: <Zap /> },
          { label: 'Statements', href: '/dashboard/tenant/payments/statements', icon: <FileText /> },
          { label: 'Receipts', href: '/dashboard/tenant/receipts', icon: <Receipt /> },
          { label: 'Invoices', href: '/dashboard/tenant/invoices', icon: <FileCheck2 /> },
          { label: 'Payment methods', href: '/dashboard/tenant/payments/methods', icon: <Landmark /> },
        ],
      },
      { label: 'Wallet', href: '/dashboard/tenant/wallet', icon: <Wallet className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Property services',
    items: [
      {
        label: 'Maintenance', mobileLabel: 'Repairs', href: '/dashboard/tenant/maintenance', icon: <Wrench className="h-5 w-5" />,
        children: [
          { label: 'New request', href: '/dashboard/tenant/maintenance/new', icon: <Plus /> },
          { label: 'Emergency assistance', href: '/dashboard/tenant/maintenance/emergency', icon: <AlertTriangle /> },
          { label: 'Maintenance protocol', href: '/dashboard/tenant/maintenance/protocol', icon: <BookOpen /> },
        ],
      },
      { label: 'Electricity', href: '/dashboard/tenant/electricity', icon: <Zap className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      {label:'Subscription', href:'/dashboard/tenant/subscription',icon:<Wallet />},
      {
        label: 'My profile', href: '/dashboard/tenant/profile', icon: <User className="h-5 w-5" />,
        children: [
          { label: 'Verification centre', href: '/dashboard/tenant/verification', icon: <ShieldCheck /> },
          { label: 'My documents', href: '/dashboard/tenant/documents', icon: <FileCheck2 /> },
          { label: 'Screening', href: '/dashboard/tenant/screening', icon: <ShieldCheck /> },
          { label: 'Notifications', href: '/dashboard/tenant/notifications', icon: <Bell /> },
        ],
      },
      {
        label: 'Settings', href: '/dashboard/tenant/settings', icon: <Cog className="h-5 w-5" />,
        children: [{ label: 'Account security', href: '/dashboard/tenant/settings/mfa', icon: <LockKeyhole /> }],
      },
      { label: 'Help & support', href: '/dashboard/tenant/support', icon: <LifeBuoy className="h-5 w-5" /> },
    ],
  },
];

export function getActiveNavHref(
  navigation: Array<NavItem | NavSection>,
  pathname: string | null
): string | null {
  if (!pathname) return null;
  let active: string | null = null;

  const consider = (item: NavItem) => {
    // Related destinations (e.g. receipts under payments) can be sibling routes.
    item.children?.forEach(consider);
    const href = item.href;
    if (!href || (pathname !== href && !pathname.startsWith(`${href}/`))) return;
    if (active === null || href.length > active.length) active = href;
  };

  navigation.forEach((entry) => {
    if ('items' in entry) entry.items.forEach(consider);
    else consider(entry);
  });

  return active;
}

export const AGENT_NAVIGATION: Array<NavItem | NavSection> = [
  {
    title: 'Workspace',
    items: [
      { label: 'Dashboard', mobileLabel: 'Home', href: '/dashboard/agent', icon: <Home className="h-5 w-5" /> },
      { label: 'Assigned properties', mobileLabel: 'Properties', href: '/dashboard/agent/properties', icon: <Building2 className="h-5 w-5" /> },
      { label: 'Calendar & viewings', mobileLabel: 'Calendar', href: '/dashboard/agent/schedule', icon: <CalendarDays className="h-5 w-5" /> },
      { label: 'Invitations', mobileLabel: 'Invites', href: '/dashboard/agent/invites', icon: <Mail className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Business',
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
          { label: 'Electricity', href: '/dashboard/agent/electricity' },
          { label: 'Turnover tasks', href: '/dashboard/agent/turnover' },
          { label: 'Inspections', href: '/dashboard/agent/inspections' },
          { label: 'Documents', href: '/dashboard/agent/documents' },
          { label: 'Rent collection', href: '/dashboard/agent/collections' },
        ],
      },
      {
        label: 'Short lets',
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
    title: 'Finance & inbox',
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
      { label: 'Messages', href: '/dashboard/agent/messages', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      {label:'Subscription', href:'/dashboard/agent/subscription',icon:<Wallet />},
      {
        label: 'Account',
        href: '/dashboard/agent/profile',
        icon: <User className="h-5 w-5" />,
        children: [
          { label: 'Profile', href: '/dashboard/agent/profile' },
          { label: 'Verification', href: '/dashboard/agent/verifications' },
          { label: 'Identity & business checks', href: '/dashboard/verification' },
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
  { label: 'Electricity', href: '/dashboard/admin/electricity', icon: <Zap className="h-5 w-5" /> },
  { label: 'Due diligence', href: '/dashboard/admin/due-diligence', icon: <ShieldCheck className="h-5 w-5" /> },
  { label: 'Verification centre', href: '/dashboard/verification', icon: <ShieldCheck className="h-5 w-5" /> },
  { label: 'Reports', href: '/dashboard/admin/reports', icon: <FileText className="h-5 w-5" /> },
  { label: 'Revenue', href: '/dashboard/admin/revenue', icon: <DollarSign className="h-5 w-5" /> },
  { label:'Subscription',href:'/dashboard/admin/subscription',icon:<Wallet />},
  { label: 'Settings', href: '/dashboard/admin/settings', icon: <Cog className="h-5 w-5" /> },
  { label: 'MFA Settings', href: '/dashboard/admin/settings/mfa', icon: <ShieldCheck className="h-5 w-5" /> },
  { label: 'Support operations', href: '/dashboard/admin/support', icon: <LifeBuoy className="h-5 w-5" /> },
  { label: 'Partner requests', href: '/dashboard/admin/partners', icon: <Briefcase className="h-5 w-5" /> },
  { label: 'Withdrawals', href: '/dashboard/admin/transactions/withdrawals', icon: <CircleDollarSign className="h-5 w-5" /> },
  { label: 'My Profile', href: '/dashboard/admin/profile', icon: <User className="h-5 w-5" /> },
];

export const ACCOUNTANT_NAVIGATION: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard/accountant', icon: <ChartNoAxesCombined className="h-5 w-5" /> },
  { label: 'Rent & Payments', href: '/dashboard/accountant/payments', icon: <DollarSign className="h-5 w-5" /> },
  { label: 'Reports', href: '/dashboard/accountant/reports', icon: <FileText className="h-5 w-5" /> },
  { label: 'Messages', href: '/dashboard/accountant/messages', icon: <MessageSquare className="h-5 w-5" /> },
  { label: 'Verification centre', href: '/dashboard/verification', icon: <ShieldCheck className="h-5 w-5" /> },
  { label: 'My Profile', href: '/dashboard/accountant/profile', icon: <User className="h-5 w-5" /> },
];

// Portfolio subviews share one page. Use the same destination for a tab
// and its corresponding detail routes so the rail and header stay in sync.
export function estateMenuPath(pathname: string, tab: string | null) {
  const portfolio = '/dashboard/estate-manager/portfolio';
  if (pathname === portfolio && tab && ['buildings', 'units', 'listings'].includes(tab)) {
    return `${portfolio}?tab=${tab}`;
  }
  if (pathname.startsWith(`${portfolio}/buildings/`)) return `${portfolio}?tab=buildings`;
  if (pathname.startsWith('/dashboard/estate-manager/units/')) return `${portfolio}?tab=units`;
  if (pathname.startsWith('/dashboard/estate-manager/listings/')) return `${portfolio}?tab=listings`;
  return pathname;
}

function estateGroup(label: string, path: string, icon: React.ReactNode, mobileLabel?: string): NavItem {
  const href = '/dashboard/estate-manager/' + path;
  const children = getWorkspaceTabs('estate_manager', href).tabs
    .filter(tab => tab.href !== href && tab.href !== '/dashboard/estate-manager/electricity')
    .map(({ label, href }) => ({ label, href }));
  if (path === 'portfolio') children.push({ label: 'Portfolio analytics', href: href + '/analytics' });
  if (path === 'shortlets') {
    children.push({ label: 'Inspections', href: href + '/inspections' }, { label: 'Expenses', href: href + '/expenses' });
  }
  return { label, href, icon, mobileLabel, children };
}

export const ESTATE_MANAGER_NAVIGATION: NavSection[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Dashboard', mobileLabel: 'Home', href: '/dashboard/estate-manager', icon: <Home /> },
      estateGroup('Portfolio', 'portfolio', <Building2 />, 'Portfolio'),
      estateGroup('Tenants & residents', 'tenants', <Users />, 'Tenants'),
      { label: 'Messages', mobileLabel: 'Messages', href: '/dashboard/estate-manager/messages', icon: <MessageSquare /> },
    ],
  },
  {
    title: 'Property management',
    items: [
      estateGroup('Shortlets', 'shortlets', <CalendarDays />),
      { label: 'Maintenance requests', href: '/dashboard/estate-manager/maintenance', icon: <Wrench /> },
      { label: 'Turnover', href: '/dashboard/estate-manager/turnover', icon: <RefreshCw /> },
      { label: 'Electricity', href: '/dashboard/estate-manager/electricity', icon: <Zap /> },
      { label: 'Facility utilities', href: '/dashboard/estate-manager/utilities', icon: <Landmark /> },
    ],
  },
  {
    title: 'Money & documents',
    items: [
      estateGroup('Finance', 'financials', <Wallet />),
      estateGroup('Agreements', 'agreements', <FileCheck2 />),
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Organization', href: '/dashboard/estate-manager/organizations', icon: <Briefcase />,
        children: [{ label: 'Team access', href: '/dashboard/estate-manager/invite-property-manager' }] },
      { label: 'Verification centre', href: '/dashboard/verification', icon: <ShieldCheck /> },
      estateGroup('My profile', 'profile', <User />),
      { label: 'Help & support', href: '/support', icon: <LifeBuoy /> },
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


