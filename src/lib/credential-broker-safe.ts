import {
  getCredentialStatuses,
  hasVerifiedCredential,
  type CredentialStatus,
  type CredentialType,
} from './credential-broker';

function isMissingCredentialStore(error: unknown) {
  const candidate = error as { code?: unknown; meta?: { table?: unknown }; message?: unknown };
  return candidate.code === 'P2021' && /verified_credentials/i.test(String(candidate.meta?.table || candidate.message || ''));
}

/**
 * Status surfaces must keep rendering while an older deployment is waiting
 * for the credential-proof migration. A missing proof table means unknown,
 * never verified; writes still fail loudly until the migration is applied.
 */
export async function getCredentialStatusesSafe(userId: string): Promise<CredentialStatus[]> {
  try {
    return await getCredentialStatuses(userId);
  } catch (error) {
    if (!isMissingCredentialStore(error)) throw error;
    console.warn('Credential status is unavailable until verified_credentials is migrated.');
    return [];
  }
}

export async function hasVerifiedCredentialSafe(userId: string, type: CredentialType) {
  try {
    return await hasVerifiedCredential(userId, type);
  } catch (error) {
    if (!isMissingCredentialStore(error)) throw error;
    console.warn(`Credential check for ${type} is unavailable until verified_credentials is migrated.`);
    return false;
  }
}
