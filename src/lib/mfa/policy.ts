export function isTenantMfaRequired(): boolean {
  return ['1', 'true', 'required'].includes((process.env.TENANT_MFA_POLICY || '').trim().toLowerCase());
}

export function getTenantMfaPolicy() {
  return {
    required: isTenantMfaRequired(),
    source: isTenantMfaRequired() ? 'Propatibox' as const : 'optional' as const,
    organisationPoliciesSupported: false,
  };
}
