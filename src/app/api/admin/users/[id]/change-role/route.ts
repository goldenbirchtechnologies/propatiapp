import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { updateUserAdminSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit-log';

const roleChange = updateUserAdminSchema.pick({ role: true }).required();

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const parsed = roleChange.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
  }

  const { id } = await params;
  try {
    await prisma.user.update({ where: { id }, data: parsed.data });
    await createAuditLog({
      adminId: auth.user.id,
      action: 'update_user',
      targetType: 'user',
      targetId: id,
      details: { changes: parsed.data },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error changing user role:', error);
    return NextResponse.json({ error: 'Failed to change user role' }, { status: 500 });
  }
}
