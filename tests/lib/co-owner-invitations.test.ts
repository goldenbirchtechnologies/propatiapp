import { describe, expect, it } from 'vitest';
import { showCoOwnerInvitations } from '@/lib/account-role';

describe('co-owner invitation visibility', () => {
  it.each(['tenant', 'landlord', 'agent', 'estate_manager'])('shows invitations on the %s home only', role => {
    const home = '/dashboard/' + role.replace('_', '-');
    expect(showCoOwnerInvitations(role, home)).toBe(true);
    expect(showCoOwnerInvitations(role, home + '/profile')).toBe(false);
  });

  it('skips the customer-only request for admins, signed-out visitors and unknown roles', () => {
    expect(showCoOwnerInvitations('admin', '/dashboard/admin')).toBe(false);
    expect(showCoOwnerInvitations(undefined, '/dashboard')).toBe(false);
    expect(showCoOwnerInvitations('other', '/dashboard/other')).toBe(false);
  });
});
