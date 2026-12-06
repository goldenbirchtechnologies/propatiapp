import { describe, expect, it } from 'vitest';
import {
  getWorkspaceBreadcrumbs,
  getWorkspaceCommands,
  getWorkspaceContext,
} from '@/lib/workspace-navigation';

describe('workspace navigation', () => {
  it('maps specific landlord routes before their parent finance module', () => {
    expect(
      getWorkspaceContext('landlord', '/dashboard/landlord/financials/overdue')?.group?.label
    ).toBe('Rental Management');
    expect(
      getWorkspaceContext('landlord', '/dashboard/landlord/financials/withdrawals')?.group?.label
    ).toBe('Finance');
  });

  it('creates contextual breadcrumbs for detail pages', () => {
    expect(
      getWorkspaceBreadcrumbs('landlord', '/dashboard/landlord/properties/property-1')
    ).toEqual([
      { label: 'My Properties', href: '/dashboard/landlord/properties' },
      { label: 'Property details' },
    ]);
    expect(
      getWorkspaceBreadcrumbs(
        'estate_manager',
        '/dashboard/estate-manager/maintenance/ticket-1'
      )
    ).toEqual([
      { label: 'Maintenance', href: '/dashboard/estate-manager/maintenance' },
      { label: 'Request details' },
    ]);
  });

  it('keeps landlord and estate-manager commands in separate workspaces', () => {
    const landlordCommands = getWorkspaceCommands('landlord');
    const estateCommands = getWorkspaceCommands('estate_manager');

    expect(landlordCommands.some((command) => command.href.includes('/estate-manager'))).toBe(false);
    expect(
      estateCommands.some(
        (command) => command.href === '/dashboard/estate-manager/financials'
      )
    ).toBe(true);
    expect(new Set(estateCommands.map((command) => command.href)).size).toBe(estateCommands.length);
  });
});
