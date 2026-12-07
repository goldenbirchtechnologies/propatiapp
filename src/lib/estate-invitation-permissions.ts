export type InvitationRole = 'manager' | 'owner';

export type PermissionDefinition = {
  id: string;
  label: string;
  description: string;
  sensitive?: boolean;
};

export type PermissionGroup = {
  id: string;
  label: string;
  description: string;
  permissions: PermissionDefinition[];
};

export const MANAGER_PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: 'tenants',
    label: 'Tenant management',
    description: 'Keep resident records accurate and up to date.',
    permissions: [
      { id: 'view_tenants', label: 'View tenants', description: 'See resident profiles and tenancy status.' },
      { id: 'add_tenants', label: 'Add tenants', description: 'Add a tenant to an available unit.' },
      { id: 'edit_tenants', label: 'Edit tenant information', description: 'Update contact and tenancy details.' },
      { id: 'remove_tenants', label: 'Remove or archive tenant records', description: 'End access to a tenant record after the supported workflow is complete.', sensitive: true },
    ],
  },
  {
    id: 'leases',
    label: 'Lease management',
    description: 'Control the day-to-day lease workflow.',
    permissions: [
      { id: 'view_leases', label: 'View leases', description: 'Read lease terms, dates and status.' },
      { id: 'create_leases', label: 'Create leases', description: 'Prepare a new lease for approval.' },
      { id: 'edit_leases', label: 'Edit leases', description: 'Update lease details before execution.' },
      { id: 'renew_leases', label: 'Renew leases', description: 'Prepare a renewal for an existing tenant.' },
      { id: 'terminate_leases', label: 'Terminate leases', description: 'End a lease on behalf of the estate.', sensitive: true },
    ],
  },
  {
    id: 'finance',
    label: 'Financial management',
    description: 'Separate financial visibility from transaction privileges.',
    permissions: [
      { id: 'view_payments', label: 'View payment records', description: 'Read rent and invoice payment history.' },
      { id: 'record_payments', label: 'Record payments', description: 'Mark a payment as received.', sensitive: true },
      { id: 'manage_invoices', label: 'Manage invoices', description: 'Create, edit and send estate invoices.' },
      { id: 'view_financial_reports', label: 'View financial reports', description: 'Open financial reporting and summaries.' },
      { id: 'view_financial_summaries', label: 'View financial summaries', description: 'See high-level income and collection totals.' },
    ],
  },
  {
    id: 'documents',
    label: 'Documents & agreements',
    description: 'Choose whether this person can read, add or manage estate records.',
    permissions: [
      { id: 'view_property_documents', label: 'View property documents', description: 'Read documents attached to assigned properties.' },
      { id: 'upload_property_documents', label: 'Upload property documents', description: 'Add supporting property records.' },
      { id: 'create_agreements', label: 'Create agreements', description: 'Prepare an agreement where authorized.' },
      { id: 'upload_agreements', label: 'Upload agreements', description: 'Attach executed agreements to the workspace.' },
      { id: 'manage_agreement_records', label: 'Manage agreement records', description: 'Organize and update agreement records.' },
    ],
  },
  {
    id: 'maintenance',
    label: 'Maintenance management',
    description: 'Route requests and keep property work moving.',
    permissions: [
      { id: 'view_maintenance', label: 'View maintenance requests', description: 'See requests raised for assigned properties.' },
      { id: 'create_maintenance', label: 'Create maintenance requests', description: 'Open a request on behalf of a resident or property.' },
      { id: 'assign_maintenance', label: 'Assign maintenance tasks', description: 'Send work to a vendor or team member.' },
      { id: 'update_maintenance', label: 'Update request status', description: 'Move work through its operational statuses.' },
      { id: 'resolve_maintenance', label: 'Resolve maintenance requests', description: 'Close a request after work is completed.' },
      { id: 'approve_expenditure', label: 'Approve maintenance expenditure', description: 'Authorize spend against an assigned property.', sensitive: true },
    ],
  },
  {
    id: 'operations',
    label: 'Inspections & property operations',
    description: 'Give the manager operational control without widening financial access.',
    permissions: [
      { id: 'view_inspections', label: 'View inspections', description: 'Read inspection schedules and reports.' },
      { id: 'schedule_inspections', label: 'Schedule inspections', description: 'Book an inspection for an assigned property.' },
      { id: 'manage_inspections', label: 'Manage inspection records', description: 'Update inspection notes and outcomes.' },
      { id: 'manage_property_operations', label: 'Manage assigned property operations', description: 'Coordinate routine work for assigned properties.' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports & analytics',
    description: 'Make reporting access explicit instead of bundling it into finance.',
    permissions: [
      { id: 'view_operational_reports', label: 'View operational reports', description: 'Review activity and service performance.' },
      { id: 'view_property_performance', label: 'View property performance reports', description: 'Review occupancy and property performance.' },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    description: 'Keep resident communication inside the workspace.',
    permissions: [
      { id: 'view_communications', label: 'View relevant communications', description: 'Read conversations tied to assigned properties.' },
      { id: 'contact_tenants', label: 'Contact tenants', description: 'Send property-related messages to residents.' },
      { id: 'manage_property_communications', label: 'Manage property-related communication', description: 'Organize supported property conversations.' },
    ],
  },
];

export const OWNER_PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: 'ownership',
    label: 'Ownership & property information',
    description: 'Read the properties and records connected to the owner invitation.',
    permissions: [
      { id: 'view_owned_properties', label: 'View assigned owned properties', description: 'See only properties connected to this invitation.' },
      { id: 'view_property_details', label: 'View property details', description: 'Read property facts and location details.' },
      { id: 'view_ownership_information', label: 'View ownership information', description: 'See the ownership record and related information.' },
      { id: 'view_property_documents', label: 'View property documents', description: 'Read documents attached to owned properties.' },
    ],
  },
  {
    id: 'owner-finance',
    label: 'Financial visibility',
    description: 'Read financial context without granting transaction controls.',
    permissions: [
      { id: 'view_rent_collection_summaries', label: 'View rent collection summaries', description: 'See high-level collection performance.' },
      { id: 'view_payment_history', label: 'View payment history', description: 'Read payment records for owned properties.' },
      { id: 'view_financial_statements', label: 'View financial statements', description: 'Open statements associated with the property.' },
      { id: 'view_expenditure_records', label: 'View property-related expenditure records', description: 'Review recorded expenditure.' },
    ],
  },
  {
    id: 'performance',
    label: 'Property performance',
    description: 'Understand occupancy, maintenance and performance at a glance.',
    permissions: [
      { id: 'view_occupancy_information', label: 'View occupancy information', description: 'See occupancy status for owned properties.' },
      { id: 'view_property_performance_reports', label: 'View property performance reports', description: 'Review performance trends.' },
      { id: 'view_maintenance_summaries', label: 'View maintenance summaries', description: 'Review maintenance activity without managing it.' },
      { id: 'view_operational_reports', label: 'Review operational reports', description: 'Read relevant operating reports.' },
    ],
  },
  {
    id: 'owner-approval',
    label: 'Approval & administration',
    description: 'Keep any elevated owner action explicit and reviewable.',
    permissions: [
      { id: 'approve_authorized_expenses', label: 'Approve authorized expenses', description: 'Approve an expense only where the existing ownership workflow permits it.', sensitive: true },
      { id: 'view_ownership_records', label: 'Access ownership-related records', description: 'Review records tied to the ownership relationship.' },
    ],
  },
];

export const MANAGER_PERMISSION_PRESETS = {
  limited: ['view_tenants', 'view_leases', 'view_property_documents', 'view_maintenance', 'view_inspections', 'view_operational_reports', 'view_communications'],
  operations: ['view_tenants', 'add_tenants', 'edit_tenants', 'view_leases', 'create_leases', 'edit_leases', 'renew_leases', 'view_property_documents', 'upload_property_documents', 'view_maintenance', 'create_maintenance', 'assign_maintenance', 'update_maintenance', 'resolve_maintenance', 'view_inspections', 'schedule_inspections', 'manage_inspections', 'manage_property_operations', 'view_operational_reports', 'view_property_performance', 'view_communications', 'contact_tenants'],
  finance: ['view_tenants', 'view_leases', 'view_payments', 'record_payments', 'manage_invoices', 'view_financial_reports', 'view_financial_summaries'],
  full: MANAGER_PERMISSION_GROUPS.flatMap((group) => group.permissions.map((permission) => permission.id)),
} as const;

export const OWNER_PERMISSION_PRESETS = {
  limited: ['view_owned_properties', 'view_property_details', 'view_ownership_information', 'view_property_documents', 'view_occupancy_information', 'view_maintenance_summaries'],
  finance: ['view_owned_properties', 'view_property_details', 'view_ownership_information', 'view_property_documents', 'view_rent_collection_summaries', 'view_payment_history', 'view_financial_statements', 'view_expenditure_records'],
} as const;

export const ALL_INVITATION_PERMISSION_IDS = new Set([
  ...MANAGER_PERMISSION_GROUPS.flatMap((group) => group.permissions.map((permission) => permission.id)),
  ...OWNER_PERMISSION_GROUPS.flatMap((group) => group.permissions.map((permission) => permission.id)),
]);

export function normalizeInvitationPermissions(value: unknown, role: InvitationRole): string[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set((role === 'manager' ? MANAGER_PERMISSION_GROUPS : OWNER_PERMISSION_GROUPS).flatMap((group) => group.permissions.map((permission) => permission.id)));
  return [...new Set(value.filter((permission): permission is string => typeof permission === 'string' && allowed.has(permission)))];
}

export function permissionLabel(permissionId: string): string {
  const definition = [...MANAGER_PERMISSION_GROUPS, ...OWNER_PERMISSION_GROUPS]
    .flatMap((group) => group.permissions)
    .find((permission) => permission.id === permissionId);
  return definition?.label ?? permissionId.replaceAll('_', ' ');
}
