'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCurrentUser, getRoleRedirectPath } from '@/lib/auth';
import { resolveWorkspaceContext } from '@/lib/workspace-context';
import { canOpenEstateDashboard } from '@/lib/workspace-overview';
import { estatePreference, validWorkspaceId, workspacePath } from '@/lib/workspace-selection';

async function selectEstate(accountId: string, orgId: string | null, openDashboard: boolean) {
  const actor = await getCurrentUser();
  if (!actor || actor.id !== accountId || actor.role !== 'estate_manager') return false;
  if (orgId !== null) {
    if (!validWorkspaceId(orgId)) return false;
    const context = await resolveWorkspaceContext(actor, orgId);
    if (!context.allowed || context.access === 'platform_admin') return false;
    if (openDashboard && !canOpenEstateDashboard(actor, context.member?.role ?? 'owner')) return false;
  }
  const jar = await cookies();
  jar.set(estatePreference, orgId ? JSON.stringify([actor.id, orgId]) : '', {
    httpOnly: true, path: '/dashboard', sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    ...(orgId ? {} : { maxAge: 0 }),
  });
  return true;
}

export async function saveEstateSelection(accountId: string, orgId: string) {
  return validWorkspaceId(orgId) && selectEstate(accountId, orgId, false);
}

export async function enterEstate(accountId: string, orgId: string | null) {
  const saved = await selectEstate(accountId, orgId, true);
  redirect(saved ? getRoleRedirectPath('estate_manager') : workspacePath + '?unavailable=1');
}
