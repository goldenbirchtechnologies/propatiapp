/**
 * Canonical property-management scopes for agent mandates.
 *
 * Permissions are persisted as JSON on invites and assignments. Keeping their
 * labels and aliases here makes the invitation form, server-side authorization,
 * and presentation of an existing mandate use the same contract.
 */

export const AGENT_SCOPE_DEFINITIONS = [
  {
    id: 'edit_property',
    label: 'Edit property information',
    description: 'Update the property name, description, and marketing-facing details.',
  },
  {
    id: 'manage_units',
    label: 'Manage units',
    description: 'Manage unit availability, listing state, and unit-level property work.',
  },
  {
    id: 'view_documents',
    label: 'View documents',
    description: 'Open documents that the owner has made available for this property.',
  },
  {
    id: 'manage_documents',
    label: 'Upload and manage documents',
    description: 'Upload, replace, and organise property documents and media.',
  },
  {
    id: 'contact_owner',
    label: 'Contact owner',
    description: 'See owner contact details and communicate through the platform.',
  },
  {
    id: 'publish_listings',
    label: 'Publish listings',
    description: 'Create, edit, publish, pause, and withdraw marketplace listings.',
  },
  {
    id: 'view_applications',
    label: 'View applications',
    description: 'Review tenant applications and screening information for assigned properties.',
  },
  {
    id: 'manage_tenancy',
    label: 'Manage tenancy & leases',
    description: 'Manage tenants, leases, and agreement preparation for assigned properties.',
  },
  {
    id: 'view_financials',
    label: 'View financial information',
    description: 'View property financial information, collections, and owner-facing reports.',
  },
  {
    id: 'negotiate_terms',
    label: 'Negotiate terms',
    description: 'Discuss and prepare proposed rental, sale, and lease terms.',
  },
  {
    id: 'view_analytics',
    label: 'View performance analytics',
    description: 'View listing views, enquiries, viewings, and performance reports.',
  },
  {
    id: 'manage_team',
    label: 'Manage team',
    description: 'Manage delegated team access without being able to expand your own mandate.',
  },
] as const;

export type AgentScopeId = (typeof AGENT_SCOPE_DEFINITIONS)[number]['id'];

export const AGENT_ADDITIONAL_PERMISSIONS = [
  {
    id: 'view_inquiries',
    label: 'View enquiries',
    description: 'Read leads and enquiries associated with assigned properties.',
  },
  {
    id: 'manage_inspections',
    label: 'Manage inspections & viewings',
    description: 'Schedule and update inspections and customer viewings.',
  },
] as const;

export type AgentAdditionalPermissionId =
  (typeof AGENT_ADDITIONAL_PERMISSIONS)[number]['id'];

/**
 * Legacy permission names remain readable so existing accepted mandates keep
 * working after this catalog is introduced.
 */
const PERMISSION_ALIASES: Record<string, string[]> = {
  edit_property: [
    'edit_property',
    'edit_property_information',
    'manage_property',
    'edit_properties',
  ],
  manage_units: [
    'manage_units',
    'edit_units',
    'add_units',
    'manage_unit_inventory',
  ],
  view_documents: [
    'view_documents',
    'view_property_documents',
    'download_permitted_documents',
  ],
  manage_documents: [
    'manage_documents',
    'upload_documents',
    'manage_property_documents',
    'upload_marketing_media',
  ],
  contact_owner: [
    'contact_owner',
    'communicate_with_owner',
    'owner_communication',
  ],
  publish_listings: [
    'publish_listings',
    'publish_listing',
    'add_listings',
    'create_listing',
    'create_marketing_listing',
    'edit_listings',
    'edit_marketing_content',
    'manage_shortlets',
    'manage_shortlet_bookings',
    'manage_bookings',
    'manage_turnover_tasks',
    'manage_turnover',
  ],
  view_applications: [
    'view_applications',
    'add_screening_notes',
    'recommend_application_decision',
  ],
  manage_tenancy: [
    'manage_tenancy',
    'manage_tenants',
    'manage_leases',
    'view_agreements',
    'generate_agreements',
    'upload_agreements',
  ],
  view_financials: [
    'view_financials',
    'view_financial_information',
    'record_payments',
  ],
  negotiate_terms: [
    'negotiate_terms',
    'negotiate',
    'negotiate_pricing',
  ],
  view_analytics: [
    'view_analytics',
    'view_performance_analytics',
    'view_reports',
  ],
  manage_team: [
    'manage_team',
  ],
  view_inquiries: [
    'view_inquiries',
    'view_leads',
    'manage_leads',
  ],
  manage_inspections: [
    'manage_inspections',
    'schedule_viewings',
    'schedule_inspections',
    'view_viewings',
  ],
};

const PERMISSION_GROUPS = new Map<string, string>();
for (const [canonical, aliases] of Object.entries(PERMISSION_ALIASES)) {
  for (const alias of aliases) PERMISSION_GROUPS.set(alias, canonical);
}

const LABELS = new Map<string, string>();
for (const scope of [...AGENT_SCOPE_DEFINITIONS, ...AGENT_ADDITIONAL_PERMISSIONS]) {
  LABELS.set(scope.id, scope.label);
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function agentPermissionGroup(permission: string): string {
  return PERMISSION_GROUPS.get(permission) ?? permission;
}

/**
 * Matches a granted permission against one or more accepted names using the
 * canonical alias table. This is the single runtime check for legacy and new
 * permissions.
 */
export function matchesAgentPermission(
  grantedValue: unknown,
  ...accepted: string[]
): boolean {
  const groups = new Set(strings(grantedValue).map(agentPermissionGroup));
  if (groups.has('manage_documents')) groups.add('view_documents');
  if (groups.has('manage_tenancy')) groups.add('view_applications');
  return accepted.some((permission) => groups.has(agentPermissionGroup(permission)));
}

/** Exact-name check for legacy sub-actions that must not be implied by a read scope. */
export function hasLiteralAgentPermission(
  grantedValue: unknown,
  ...accepted: string[]
): boolean {
  const granted = new Set(strings(grantedValue));
  return accepted.some((permission) => granted.has(permission));
}

export function canCreateMarketplaceListing(permissions: unknown): boolean {
  return matchesAgentPermission(permissions, 'publish_listings');
}

export function canPublishMarketplaceListing(permissions: unknown): boolean {
  return matchesAgentPermission(permissions, 'publish_listings');
}

export function agentPermissionLabel(permission: string): string {
  return LABELS.get(agentPermissionGroup(permission))
    ?? permission.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

export function normalizeAgentPermissions(value: unknown): string[] {
  const canonical = new Map<string, string>();
  for (const permission of strings(value)) {
    const group = agentPermissionGroup(permission);
    const known = LABELS.has(group);
    canonical.set(known ? group : permission, known ? group : permission);
  }
  return [...canonical.values()];
}

export const AGENT_SCOPE_IDS = AGENT_SCOPE_DEFINITIONS.map((scope) => scope.id);
export const AGENT_ADDITIONAL_PERMISSION_IDS = AGENT_ADDITIONAL_PERMISSIONS.map(
  (permission) => permission.id,
);

export const AGENT_PERMISSION_PRESETS = {
  Agent: [
    'view_documents',
    'publish_listings',
    'view_applications',
    'negotiate_terms',
    'view_analytics',
    'view_inquiries',
    'manage_inspections',
  ],
  'Property Manager': [
    'edit_property',
    'manage_units',
    'view_documents',
    'manage_documents',
    'contact_owner',
    'publish_listings',
    'view_applications',
    'manage_tenancy',
    'view_financials',
    'negotiate_terms',
    'view_analytics',
    'view_inquiries',
    'manage_inspections',
  ],
  'Owner Co-Manager': [
    ...AGENT_SCOPE_IDS,
    ...AGENT_ADDITIONAL_PERMISSION_IDS,
  ],
} as const;
