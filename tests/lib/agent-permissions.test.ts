import { describe, expect, it } from 'vitest';
import {
  AGENT_PERMISSION_PRESETS,
  AGENT_SCOPE_DEFINITIONS,
  canCreateMarketplaceListing,
  hasLiteralAgentPermission,
  matchesAgentPermission,
  normalizeAgentPermissions,
} from '@/lib/agent-permissions';

describe('agent permission scopes', () => {
  it('exposes the twelve requested property-management scopes', () => {
    expect(AGENT_SCOPE_DEFINITIONS).toHaveLength(12);
    expect(AGENT_SCOPE_DEFINITIONS.map((scope) => scope.id)).toEqual([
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
      'manage_team',
    ]);
  });

  it('treats legacy listing permissions as the publish-listings scope', () => {
    expect(canCreateMarketplaceListing(['add_listings'])).toBe(true);
    expect(canCreateMarketplaceListing(['create_marketing_listing'])).toBe(true);
    expect(canCreateMarketplaceListing(['publish_listings'])).toBe(true);
    expect(canCreateMarketplaceListing(['view_documents'])).toBe(false);
  });

  it('maps allowed legacy scopes to the canonical invitation scope', () => {
    expect(normalizeAgentPermissions(['upload_documents'])).toEqual(['manage_documents']);
    expect(normalizeAgentPermissions(['record_payments'])).toEqual(['view_financials']);
    expect(normalizeAgentPermissions(['view_property_documents'])).toEqual(['view_documents']);
  });

  it('lets document and tenancy management include the corresponding read scope', () => {
    expect(matchesAgentPermission(['manage_documents'], 'view_documents')).toBe(true);
    expect(matchesAgentPermission(['manage_tenancy'], 'view_applications')).toBe(true);
    expect(
      hasLiteralAgentPermission(['manage_documents'], 'view_documents'),
    ).toBe(false);
    expect(canCreateMarketplaceListing(['manage_documents'])).toBe(false);
  });

  it('does not let a read-only scope imply a write sub-action', () => {
    expect(
      hasLiteralAgentPermission(['view_applications'], 'recommend_application_decision'),
    ).toBe(false);
    const preset = AGENT_PERMISSION_PRESETS.Agent;
    expect(preset).toContain('view_applications');
    expect(preset).not.toContain('recommend_application_decision');
  });
});
