import type { UserRole } from '@prisma/client';

export const CO_OWNER_ROLES = ['landlord', 'agent', 'tenant', 'estate_manager'] as const satisfies readonly UserRole[];

export function showCoOwnerInvitations(role: string | undefined, pathname: string) {
  return CO_OWNER_ROLES.some(candidate => candidate === role && pathname === '/dashboard/' + candidate.replace('_', '-'));
}

/** Clerk public metadata can seed a new customer. Only admins change stored roles. */
export function initialAccountRole(claim: unknown): Exclude<UserRole, 'admin'> {
  switch (claim) {
    case 'landlord':
    case 'agent':
    case 'estate_manager':
      return claim;
    default:
      return 'tenant';
  }
}
