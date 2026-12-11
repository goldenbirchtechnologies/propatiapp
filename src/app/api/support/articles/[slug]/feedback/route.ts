import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { SupportTicketDepartment, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { getSupportArticle } from '@/lib/support';

const schema = z.object({ helpful: z.boolean(), comment: z.string().trim().max(500).optional() });

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  let article = await prisma.supportArticle.findUnique({ where: { slug }, select: { id: true, status: true } });
  if (!article) {
    const catalogueArticle = getSupportArticle(slug, auth.user.role);
    if (catalogueArticle) {
      article = await prisma.supportArticle.create({
        data: {
          slug: catalogueArticle.slug,
          title: catalogueArticle.title,
          excerpt: catalogueArticle.excerpt,
          content: catalogueArticle.content.join('\n'),
          department: catalogueArticle.department as SupportTicketDepartment,
          status: 'published',
          visibleToRoles: catalogueArticle.roles as UserRole[],
          readingTimeMinutes: catalogueArticle.readingTimeMinutes,
          publishedAt: new Date(),
        },
        select: { id: true, status: true },
      });
    }
  }
  if (!article || article.status !== 'published') return NextResponse.json({ error: 'Article not found' }, { status: 404 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Tell us whether this article helped.' }, { status: 400 });
  const feedback = await prisma.supportArticleFeedback.upsert({ where: { articleId_userId: { articleId: article.id, userId: auth.user.id } }, update: parsed.data, create: { articleId: article.id, userId: auth.user.id, ...parsed.data } });
  return NextResponse.json({ success: true, data: feedback });
}
