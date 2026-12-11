export type WorkspaceRole = 'landlord' | 'estate_manager' | 'agent';

export interface WorkspaceTab {
  label: string;
  href: string;
}

export interface WorkspaceGroup {
  label: string;
  match: string[];
  tabs: WorkspaceTab[];
}

export interface WorkspaceDefinition {
  homeHref: string;
  label: string;
  groups: WorkspaceGroup[];
}

export interface WorkspaceContext {
  role: WorkspaceRole;
  workspace: WorkspaceDefinition;
  group: WorkspaceGroup | null;
  tab: WorkspaceTab | null;
}

export interface WorkspaceBreadcrumb {
  label: string;
  href?: string;
}

export interface WorkspaceCommand extends WorkspaceTab {
  group: string;
}

const LANDLORD_WORKSPACE: WorkspaceDefinition = {
  homeHref: '/dashboard/landlord',
  label: 'Landlord workspace',
  groups: [
    {
      label: 'My Properties',
      match: ['/dashboard/landlord/properties', '/dashboard/landlord/portfolio', '/dashboard/landlord/vacancies', '/dashboard/landlord/listing'],
      tabs: [
        { label: 'Properties', href: '/dashboard/landlord/properties' },
        { label: 'Vacancies', href: '/dashboard/landlord/vacancies' },
        { label: 'Portfolio performance', href: '/dashboard/landlord/portfolio' },
      ],
    },
    {
      label: 'Tenants',
      match: ['/dashboard/landlord/tenants', '/dashboard/landlord/applications', '/dashboard/landlord/screening'],
      tabs: [
        { label: 'Tenants', href: '/dashboard/landlord/tenants' },
        { label: 'Applications', href: '/dashboard/landlord/applications' },
        { label: 'Screening calls', href: '/dashboard/landlord/screening' },
      ],
    },
    {
      label: 'Agents',
      match: ['/dashboard/landlord/agents'],
      tabs: [{ label: 'Agent supervision', href: '/dashboard/landlord/agents' }],
    },
    {
      label: 'Rental Management',
      match: [
        '/dashboard/landlord/rents',
        '/dashboard/landlord/rent',
        '/dashboard/landlord/leases',
        '/dashboard/landlord/commercial/move-in',
        '/dashboard/landlord/financials/overdue',
      ],
      tabs: [
        { label: 'Overview', href: '/dashboard/landlord/rents' },
        { label: 'Rent collection', href: '/dashboard/landlord/rent' },
        { label: 'Leases', href: '/dashboard/landlord/leases' },
        { label: 'Arrears', href: '/dashboard/landlord/financials/overdue' },
        { label: 'Move-in', href: '/dashboard/landlord/commercial/move-in' },
      ],
    },
    {
      label: 'Shortlet Management',
      match: ['/dashboard/landlord/short-let'],
      tabs: [{ label: 'Shortlet overview', href: '/dashboard/landlord/short-let' }],
    },
    {
      label: 'Property Operations',
      match: ['/dashboard/landlord/maintenance', '/dashboard/landlord/turnover'],
      tabs: [
        { label: 'Maintenance', href: '/dashboard/landlord/maintenance' },
        { label: 'Turnover tasks', href: '/dashboard/landlord/turnover' },
      ],
    },
    {
      label: 'Agreements & Documents',
      match: [
        '/dashboard/landlord/agreements',
        '/dashboard/landlord/agreement',
        '/dashboard/landlord/commercial/leases',
        '/dashboard/landlord/commercial/agreements',
      ],
      tabs: [
        { label: 'Agreements', href: '/dashboard/landlord/agreements' },
        { label: 'Commercial leases', href: '/dashboard/landlord/commercial/leases' },
        { label: 'Lease negotiation', href: '/dashboard/landlord/commercial/leases/negotiation' },
        { label: 'Agreement review', href: '/dashboard/landlord/commercial/agreements/review' },
      ],
    },
    {
      label: 'Finance',
      match: [
        '/dashboard/landlord/financials',
        '/dashboard/landlord/statements',
        '/dashboard/landlord/receipts',
        '/dashboard/landlord/invoices',
        '/dashboard/landlord/revenue-forecast',
      ],
      tabs: [
        { label: 'Overview', href: '/dashboard/landlord/financials' },
        { label: 'Withdrawals', href: '/dashboard/landlord/financials/withdrawals' },
        { label: 'Invoices', href: '/dashboard/landlord/financials/invoices' },
        { label: 'Statements', href: '/dashboard/landlord/statements' },
        { label: 'Receipts', href: '/dashboard/landlord/receipts' },
        { label: 'Reports', href: '/dashboard/landlord/financials/reports' },
        { label: 'Forecasting', href: '/dashboard/landlord/financials/forecasting' },
        { label: 'Scenario builder', href: '/dashboard/landlord/financials/scenario-builder' },
        { label: 'Revenue forecast', href: '/dashboard/landlord/revenue-forecast' },
      ],
    },
    {
      label: 'Messages',
      match: ['/dashboard/landlord/messages'],
      tabs: [{ label: 'Messages', href: '/dashboard/landlord/messages' }],
    },
    {
      label: 'Account / Profile',
      match: [
        '/dashboard/landlord/profile',
        '/dashboard/landlord/verification',
        '/dashboard/landlord/verify',
        '/dashboard/landlord/onboarding',
      ],
      tabs: [
        { label: 'Profile', href: '/dashboard/landlord/profile' },
        { label: 'Verification', href: '/dashboard/landlord/verification' },
        { label: 'Property verification', href: '/dashboard/landlord/verify' },
        { label: 'Onboarding', href: '/dashboard/landlord/onboarding' },
      ],
    },
  ],
};

const ESTATE_MANAGER_WORKSPACE: WorkspaceDefinition = {
  homeHref: '/dashboard/estate-manager',
  label: 'Estate management workspace',
  groups: [
    {
      label: 'Shortlets',
      match: ['/dashboard/estate-manager/shortlets'],
      tabs: [
        { label: 'Overview', href: '/dashboard/estate-manager/shortlets' },
        { label: 'Properties & units', href: '/dashboard/estate-manager/shortlets/properties' },
        { label: 'Reservations', href: '/dashboard/estate-manager/shortlets/reservations' },
        { label: 'Availability', href: '/dashboard/estate-manager/shortlets/calendar' },
        { label: 'Guests', href: '/dashboard/estate-manager/shortlets/guests' },
        { label: 'Daily operations', href: '/dashboard/estate-manager/shortlets/operations' },
        { label: 'Housekeeping', href: '/dashboard/estate-manager/shortlets/housekeeping' },
        { label: 'Pricing & policies', href: '/dashboard/estate-manager/shortlets/pricing' },
        { label: 'Payments', href: '/dashboard/estate-manager/shortlets/payments' },
        { label: 'Reports', href: '/dashboard/estate-manager/shortlets/reports' },
        { label: 'Settings', href: '/dashboard/estate-manager/shortlets/settings' },
      ],
    },
    {
      label: 'My Estates',
      match: [
        '/dashboard/estate-manager/portfolio',
        '/dashboard/estate-manager/units',
        '/dashboard/estate-manager/listings',
        '/dashboard/estate-manager/bulk-import',
        '/dashboard/estate-manager/organizations',
      ],
      tabs: [
        { label: 'Portfolio', href: '/dashboard/estate-manager/portfolio' },
        { label: 'Buildings', href: '/dashboard/estate-manager/portfolio?tab=buildings' },
        { label: 'Units & Spaces', href: '/dashboard/estate-manager/portfolio?tab=units' },
        { label: 'Listings', href: '/dashboard/estate-manager/portfolio?tab=listings' },
        { label: 'Bulk import', href: '/dashboard/estate-manager/bulk-import' },
      ],
    },
    {
      label: 'Residents / Occupants',
      match: [
        '/dashboard/estate-manager/tenants',
        '/dashboard/estate-manager/applications',
        '/dashboard/estate-manager/move-in',
      ],
      tabs: [
        { label: 'Residents', href: '/dashboard/estate-manager/tenants' },
        { label: 'Applications', href: '/dashboard/estate-manager/applications' },
        { label: 'Move-in', href: '/dashboard/estate-manager/move-in' },
      ],
    },
    {
      label: 'Facility Management',
      match: ['/dashboard/estate-manager/utilities', '/dashboard/estate-manager/turnover'],
      tabs: [
        { label: 'Utilities', href: '/dashboard/estate-manager/utilities' },
        { label: 'Turnover tasks', href: '/dashboard/estate-manager/turnover' },
      ],
    },
    {
      label: 'Maintenance',
      match: ['/dashboard/estate-manager/maintenance'],
      tabs: [{ label: 'Requests', href: '/dashboard/estate-manager/maintenance' }],
    },
    {
      label: 'Staff & Vendors',
      match: ['/dashboard/estate-manager/invite-property-manager'],
      tabs: [{ label: 'Team access', href: '/dashboard/estate-manager/invite-property-manager' }],
    },
    {
      label: 'Agreements & Documents',
      match: [
        '/dashboard/estate-manager/agreements',
        '/dashboard/estate-manager/commercial-leases',
        '/dashboard/estate-manager/lease-review',
        '/dashboard/estate-manager/lease-negotiation',
      ],
      tabs: [
        { label: 'Agreements', href: '/dashboard/estate-manager/agreements' },
        { label: 'Commercial leases', href: '/dashboard/estate-manager/commercial-leases' },
        { label: 'Lease negotiation', href: '/dashboard/estate-manager/lease-negotiation' },
        { label: 'Lease review', href: '/dashboard/estate-manager/lease-review' },
      ],
    },
    {
      label: 'Estate Finance',
      match: [
        '/dashboard/estate-manager/financials',
        '/dashboard/estate-manager/service-charges',
        '/dashboard/estate-manager/billing',
        '/dashboard/estate-manager/invoices',
        '/dashboard/estate-manager/collections',
        '/dashboard/estate-manager/disbursements',
        '/dashboard/estate-manager/ledger',
        '/dashboard/estate-manager/reports',
        '/dashboard/estate-manager/statements',
        '/dashboard/estate-manager/receipts',
        '/dashboard/estate-manager/utility-allocations',
      ],
      tabs: [
        { label: 'Overview', href: '/dashboard/estate-manager/financials' },
        { label: 'Service charges', href: '/dashboard/estate-manager/service-charges' },
        { label: 'Billing', href: '/dashboard/estate-manager/billing' },
        { label: 'Collections', href: '/dashboard/estate-manager/collections' },
        { label: 'Disbursements', href: '/dashboard/estate-manager/disbursements' },
        { label: 'Utility allocations', href: '/dashboard/estate-manager/utility-allocations' },
        { label: 'Ledger', href: '/dashboard/estate-manager/ledger' },
        { label: 'Statements', href: '/dashboard/estate-manager/statements' },
        { label: 'Receipts', href: '/dashboard/estate-manager/receipts' },
        { label: 'Reports', href: '/dashboard/estate-manager/reports' },
      ],
    },
    {
      label: 'Messages',
      match: ['/dashboard/estate-manager/messages'],
      tabs: [{ label: 'Messages', href: '/dashboard/estate-manager/messages' }],
    },
    {
      label: 'Account / Profile',
      match: [
        '/dashboard/estate-manager/profile',
        '/dashboard/estate-manager/verification',
        '/dashboard/estate-manager/onboarding',
        '/dashboard/estate-manager/subscription',
      ],
      tabs: [
        { label: 'Profile', href: '/dashboard/estate-manager/profile' },
        { label: 'Verification', href: '/dashboard/estate-manager/verification' },
        { label: 'Onboarding', href: '/dashboard/estate-manager/onboarding' },
        { label: 'Subscription', href: '/dashboard/estate-manager/subscription' },
      ],
    },
  ],
};

const AGENT_WORKSPACE: WorkspaceDefinition = {
  homeHref: '/dashboard/agent',
  label: 'Agent workspace',
  groups: [
    {
      label: 'Marketing',
      match: ['/dashboard/agent/listings', '/dashboard/agent/market', '/dashboard/agent/analytics'],
      tabs: [
        { label: 'My listings', href: '/dashboard/agent/listings' },
        { label: 'Marketplace', href: '/dashboard/agent/market' },
        { label: 'Listing analytics', href: '/dashboard/agent/analytics' },
      ],
    },
    {
      label: 'Clients & deals',
      match: ['/dashboard/agent/clients', '/dashboard/agent/leads', '/dashboard/agent/applications', '/dashboard/agent/pipeline', '/dashboard/agent/deals', '/dashboard/agent/agreements', '/dashboard/agent/buy', '/dashboard/agent/sell', '/dashboard/agent/rents'],
      tabs: [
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
      match: ['/dashboard/agent/maintenance', '/dashboard/agent/turnover', '/dashboard/agent/inspections', '/dashboard/agent/documents', '/dashboard/agent/collections'],
      tabs: [
        { label: 'Maintenance', href: '/dashboard/agent/maintenance' },
        { label: 'Turnover tasks', href: '/dashboard/agent/turnover' },
        { label: 'Inspections', href: '/dashboard/agent/inspections' },
        { label: 'Documents', href: '/dashboard/agent/documents' },
        { label: 'Rent collection', href: '/dashboard/agent/collections' },
      ],
    },
    {
      label: 'Shortlet management',
      match: ['/dashboard/agent/short-let', '/dashboard/agent/earnings/short-let'],
      tabs: [
        { label: 'Overview', href: '/dashboard/agent/short-let' },
        { label: 'Reservations', href: '/dashboard/agent/short-let/reservations' },
        { label: 'Availability', href: '/dashboard/agent/short-let/calendar' },
        { label: 'Guests', href: '/dashboard/agent/short-let/guests' },
        { label: 'Payments & earnings', href: '/dashboard/agent/earnings/short-let' },
      ],
    },
    {
      label: 'Finance',
      match: ['/dashboard/agent/commissions', '/dashboard/agent/commission-ledger', '/dashboard/agent/withdrawals', '/dashboard/agent/invoices', '/dashboard/agent/statements', '/dashboard/agent/payments', '/dashboard/agent/receipts'],
      tabs: [
        { label: 'Overview', href: '/dashboard/agent/commissions' },
        { label: 'Commission ledger', href: '/dashboard/agent/commission-ledger' },
        { label: 'Withdrawals', href: '/dashboard/agent/withdrawals' },
        { label: 'Invoices', href: '/dashboard/agent/invoices' },
        { label: 'Statements', href: '/dashboard/agent/statements' },
        { label: 'Payment records', href: '/dashboard/agent/payments' },
      ],
    },
  ],
};

const WORKSPACES: Record<WorkspaceRole, WorkspaceDefinition> = {
  landlord: LANDLORD_WORKSPACE,
  estate_manager: ESTATE_MANAGER_WORKSPACE,
  agent: AGENT_WORKSPACE,
};

function normalizeRole(role?: string | null): WorkspaceRole | null {
  const normalized = role?.toLowerCase().replace(/-/g, '_');
  if (normalized === 'landlord' || normalized === 'estate_manager' || normalized === 'agent') {
    return normalized;
  }
  return null;
}

function matchesPath(pathname: string, route: string) {
  const routePath = route.split('?')[0];
  return pathname === routePath || pathname.startsWith(`${routePath}/`);
}

function routeScore(pathname: string, route: string) {
  if (!matchesPath(pathname, route)) return 0;
  return route.split('?')[0].length;
}

function detailLabel(pathname: string, tabHref?: string) {
  if (!tabHref) return null;
  const tabPath = tabHref.split('?')[0];
  if (!pathname.startsWith(`${tabPath}/`)) return null;
  const remainder = pathname.slice(tabPath.length + 1);
  if (!remainder) return null;
  if (remainder.startsWith('new')) return 'New record';
  if (/^[^/]+\/edit$/.test(remainder)) return 'Edit details';
  if (/^[^/]+\/publish$/.test(remainder)) return 'Publish';
  if (remainder.split('/').includes('sign')) return 'Sign agreement';

  const detailLabels: Array<[RegExp, string]> = [
    [/\/properties\/[^/]+/, 'Property details'],
    [/\/properties\/[^/]+\/units\/[^/]+/, 'Unit details'],
    [/\/tenants\/[^/]+/, 'Tenant profile'],
    [/\/applications\/[^/]+/, 'Application details'],
    [/\/maintenance\/[^/]+/, 'Request details'],
    [/\/units\/[^/]+/, 'Unit details'],
    [/\/portfolio\/buildings\/new$/, 'Add building'],
    [/\/portfolio\/buildings\/[^/]+/, 'Building details'],
    [/\/portfolio\/[^/]+/, 'Unit details'],
    [/\/agreements\/[^/]+/, 'Agreement details'],
    [/\/messages\/[^/]+/, 'Conversation'],
  ];

  return detailLabels.find(([pattern]) => pattern.test(pathname))?.[1] ?? 'Details';
}

export function getWorkspaceContext(
  role: string | null | undefined,
  pathname: string
): WorkspaceContext | null {
  const normalizedRole = normalizeRole(role);
  if (!normalizedRole) return null;

  const workspace = WORKSPACES[normalizedRole];
  let bestGroup: WorkspaceGroup | null = null;
  let bestTab: WorkspaceTab | null = null;
  let bestScore = 0;

  workspace.groups.forEach((group) => {
    group.tabs.forEach((tab) => {
      const score = routeScore(pathname, tab.href) * 2;
      if (score > bestScore) {
        bestScore = score;
        bestGroup = group;
        bestTab = tab;
      }
    });

    group.match.forEach((route) => {
      const score = routeScore(pathname, route);
      if (score > bestScore) {
        bestScore = score;
        bestGroup = group;
        bestTab = null;
      }
    });
  });

  return {
    role: normalizedRole,
    workspace,
    group: bestGroup,
    tab: bestTab,
  };
}

export function getWorkspaceBreadcrumbs(
  role: string | null | undefined,
  pathname: string
): WorkspaceBreadcrumb[] {
  const context = getWorkspaceContext(role, pathname);
  if (!context) return [];

  const { workspace, group, tab } = context;
  if (!group) {
    return [{ label: workspace.label }];
  }

  const crumbs: WorkspaceBreadcrumb[] = [
    { label: group.label, href: group.tabs[0]?.href },
  ];
  const isPrimaryTab = !tab || tab.href === group.tabs[0]?.href;
  const detail = detailLabel(pathname, tab?.href ?? group.tabs[0]?.href);

  if (tab && tab.label !== group.label && !(detail && isPrimaryTab)) {
    crumbs.push({ label: tab.label, href: detail ? tab.href : undefined });
  }
  if (detail) {
    crumbs.push({ label: detail });
  }

  return crumbs;
}

export function getWorkspaceTabs(
  role: string | null | undefined,
  pathname: string
): { group: WorkspaceGroup | null; tabs: WorkspaceTab[] } {
  const context = getWorkspaceContext(role, pathname);
  if (!context?.group || context.group.tabs.length <= 1) {
    return { group: context?.group ?? null, tabs: [] };
  }
  return { group: context.group, tabs: context.group.tabs };
}

export function getWorkspaceCommands(role: string | null | undefined): WorkspaceCommand[] {
  const normalizedRole = normalizeRole(role);
  if (!normalizedRole) return [];
  const seen = new Set<string>();
  return WORKSPACES[normalizedRole].groups.flatMap((group) =>
    group.tabs
      .filter((tab) => {
        if (seen.has(tab.href)) return false;
        seen.add(tab.href);
        return true;
      })
      .map((tab) => ({ ...tab, group: group.label }))
  );
}
