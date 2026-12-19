import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { initialAccountRole } from '@/lib/account-role';

// Compatibility for clients confirming their signup choice. A repeat request
// must never change the account's role or undo an administrator's decision.
export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => null);
  const role = body?.role;
  if (role !== initialAccountRole(role)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
  }
  if (role !== auth.user.role) {
    return NextResponse.json({ error: 'Only an administrator can change your role' }, { status: 403 });
  }
  return NextResponse.json({ success: true, data: { id: auth.user.id, role } });
}
