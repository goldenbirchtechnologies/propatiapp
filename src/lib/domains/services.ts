import { hasPermission, memberListingScope, type MemberGrant } from './management';

export const maintenancePermissions = {
  view: 'view_maintenance', create: 'create_maintenance', assign: 'assign_maintenance',
  update: 'update_maintenance', resolve: 'resolve_maintenance',
} as const;

export type MaintenanceOrgAction = keyof typeof maintenancePermissions;

export function maintenanceScope(member: MemberGrant, action: MaintenanceOrgAction) {
  if (member.role !== 'manager' && member.role !== 'maintenance') return null;
  if (!hasPermission(member, maintenancePermissions[action])) return null;
  return memberListingScope(member);
}
