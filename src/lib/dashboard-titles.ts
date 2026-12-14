const ROLE_LABELS: Record<string, string> = {
  landlord: 'Landlord',
  tenant: 'Tenant',
  agent: 'Agent',
  admin: 'Admin',
  accountant: 'Accountant',
  estate_manager: 'Estate Manager',
  'estate-manager': 'Estate Manager',
};

const TITLE_MAP: Array<[RegExp, string]> = [
  [/^\/dashboard\/tenant\/messages\/[^/]+$/, 'Conversation'],
  [/^\/dashboard\/tenant\/payments\/callback$/, 'Payment confirmation'],
  [/^\/dashboard\/tenant\/payments\/new$/, 'New payment'],
  [/^\/dashboard\/tenant\/payments\/[^/]+\/receipt$/, 'Payment receipt'],
  [/^\/dashboard\/tenant\/payments\/(?!methods$|overdue$|auto-pay$|statements$|success$)[^/]+$/, 'Transaction'],
  [/^\/dashboard\/tenant\/settings\/notifications$/, 'Notification preferences'],
  [/^\/dashboard\/tenant\/agreements\/[^/]+\/sign$/, 'Signing details'],
  [/^\/dashboard\/tenant\/agreements\/[^/]+$/, 'Agreement details'],
  [/^\/dashboard\/tenant\/applications\/[^/]+$/, 'Application details'],
  [/^\/dashboard\/tenant\/reservations\/[^/]+$/, 'Reservation details'],
  [/^\/dashboard\/tenant\/screening\/[^/]+$/, 'Screening details'],
  [/^\/dashboard\/tenant\/maintenance\/(?!new$|protocol$|emergency$)[^/]+$/, 'Request details'],
  [/^\/dashboard\/tenant\/payments\/methods\/new$/, 'Add payment method'],
  [/^\/dashboard\/tenant\/payments\/methods\/card\/callback$/, 'Card setup'],
  [/^\/dashboard\/tenant\/payments\/success$/, 'Payment confirmation'],
  [/^\/dashboard\/landlord$/, 'Dashboard'],
  [/^\/dashboard\/landlord\/portfolio$/, 'Portfolio'],
  [/^\/dashboard\/landlord\/properties$/, 'My Properties'],
  [/^\/dashboard\/landlord\/properties\/new$/, 'Add Property'],
  [/^\/dashboard\/landlord\/properties\/[^/]+$/, 'Property Details'],
  [/^\/dashboard\/landlord\/properties\/[^/]+\/units\/new$/, 'Add Unit'],
  [/^\/dashboard\/landlord\/properties\/[^/]+\/units\/[^/]+$/, 'Unit Details'],
  [/^\/dashboard\/landlord\/listing\/new$/, 'List to Marketplace'],
  [/^\/dashboard\/landlord\/listing\/[^/]+$/, 'Marketplace Listing'],
  [/^\/dashboard\/landlord\/applications$/, 'Applications'],
  [/^\/dashboard\/landlord\/applications\/[^/]+$/, 'Application Details'],
  [/^\/dashboard\/landlord\/tenants$/, 'Tenants'],
  [/^\/dashboard\/landlord\/tenants\/[^/]+$/, 'Tenant Details'],
  [/^\/dashboard\/landlord\/rents$/, 'Rental overview'],
  [/^\/dashboard\/landlord\/rent$/, 'Rent collection'],
  [/^\/dashboard\/landlord\/leases$/, 'Leases & agreements'],
  [/^\/dashboard\/landlord\/financials\/overdue$/, 'Arrears'],
  [/^\/dashboard\/landlord\/commercial\/move-in$/, 'Commercial move-in'],
  [/^\/dashboard\/landlord\/agreements$/, 'Agreements'],
  [/^\/dashboard\/landlord\/agreements\/new$/, 'New agreement'],
  [/^\/dashboard\/landlord\/commercial\/leases$/, 'Commercial leases'],
  [/^\/dashboard\/landlord\/commercial\/leases\/negotiation$/, 'Lease negotiation'],
  [/^\/dashboard\/landlord\/commercial\/agreements\/review$/, 'Agreement review'],
  [/^\/dashboard\/landlord\/messages$/, 'Messages'],
  [/^\/dashboard\/landlord\/agents$/, 'Agents'],
  [/^\/dashboard\/landlord\/maintenance$/, 'Maintenance requests'],
  [/^\/dashboard\/landlord\/turnover$/, 'Turnover tasks'],
  [/^\/dashboard\/landlord\/short-let$/, 'Short-let overview'],
  [/^\/dashboard\/landlord\/short-let\/reservations$/, 'Reservations'],
  [/^\/dashboard\/landlord\/short-let\/guests$/, 'Guests'],
  [/^\/dashboard\/landlord\/short-let\/calendar$/, 'Availability'],
  [/^\/dashboard\/landlord\/earnings\/short-let$/, 'Payments & earnings'],
  [/^\/dashboard\/landlord\/financials$/, 'Financials'],
  [/^\/dashboard\/landlord\/financials\/forecasting$/, 'Financial Forecasting'],
  [/^\/dashboard\/landlord\/financials\/scenario-builder$/, 'Scenario Builder'],
  [/^\/dashboard\/landlord\/financials\/withdrawals$/, 'Withdrawals'],
  [/^\/dashboard\/landlord\/financials\/reports$/, 'Financial Reports'],
  [/^\/dashboard\/landlord\/revenue-forecast$/, 'Revenue Forecast'],
  [/^\/dashboard\/landlord\/profile$/, 'Profile'],
  [/^\/dashboard\/landlord\/notifications$/, 'Notifications'],
  [/^\/dashboard\/landlord\/screening$/, 'Screening calls'],
  [/^\/dashboard\/landlord\/verify$/, 'Verify Property'],
];

function roleLabel(role?: string) {
  if (!role) return 'Dashboard';
  return ROLE_LABELS[role.toLowerCase()] || role.replace(/[_-]/g, ' ');
}

function titleCase(slug: string) {
  return slug
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getDashboardPageTitle(pathname: string, userRole?: string) {
  const matched = TITLE_MAP.find(([pattern]) => pattern.test(pathname));
  const role = roleLabel(userRole);
  if (matched) return `${matched[1]} - ${role}`;

  const match = pathname.match(/^\/dashboard\/[^/]+\/(.+)$/);
  if (!match) return `${role} Dashboard`;

  const parts = match[1].split('/').filter(Boolean);
  const last = parts[parts.length - 1];
  if (!last) return `${role} Dashboard`;
  return `${titleCase(last)} - ${role}`;
}
