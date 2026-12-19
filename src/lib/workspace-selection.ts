/** Session-only preference for the legacy estate pages. Never authorize a resource with it. */
export const estatePreference = 'propati-estate';
export const workspacePath = '/dashboard/workspaces';

export function workspaceHref(orgId: string) {
  return workspacePath + '?' + new URLSearchParams({ orgId });
}

export function validWorkspaceId(value: unknown): value is string {
  // Includes legacy org_ identifiers as well as Prisma CUIDs.
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
}

export function estateSelection<T extends { id: string }>(accountId: string, choices: T[], saved?: string) {
  const initial = { organization: choices[0] ?? null, stale: false };
  if (!saved) return initial;
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch {
    return { organization: null, stale: true };
  }
  if (!Array.isArray(parsed) || parsed.length !== 2 || !validWorkspaceId(parsed[1])) {
    return { organization: null, stale: true };
  }
  if (parsed[0] !== accountId) return initial;
  const organization = choices.find(org => org.id === parsed[1]) ?? null;
  return { organization, stale: !organization };
}
