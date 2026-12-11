import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { getSupportArticle } from '@/lib/support';

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  try {
    const managed = await prisma.supportArticle.findUnique({ where: { slug } });
    if (managed && (managed.status !== 'published' || (auth.user.role !== 'admin' && !managed.visibleToRoles.includes(auth.user.role)))) {
      return NextResponse.json({ error: 'Article not found' }, { status: 404 });
    }
    if (managed) {
      await prisma.supportArticle.update({ where: { id: managed.id }, data: { viewCount: { increment: 1 } } });
      return NextResponse.json({ success: true, data: managed });
    }
  } catch (error) {
    console.error('Managed support article lookup failed:', error);
  }
  const article = getSupportArticle(slug, auth.user.role);
  if (!article) return NextResponse.json({ error: 'Article not found' }, { status: 404 });
  return NextResponse.json({ success: true, data: article });
}
