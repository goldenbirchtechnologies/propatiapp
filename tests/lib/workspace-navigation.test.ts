import { describe, expect, it } from 'vitest';
import {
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
