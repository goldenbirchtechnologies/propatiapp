import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { SupportArticleStatus, SupportTicketDepartment, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { getSupportArticlesForRole } from '@/lib/support';

const createSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(3).max(180),
  excerpt: z.string().trim().max(300).optional(),
  content: z.string().trim().min(20),
  department: z.nativeEnum(SupportTicketDepartment),
  visibleToRoles: z.array(z.nativeEnum(UserRole)).min(1),
  readingTimeMinutes: z.number().int().positive().max(60).default(3),
  status: z.nativeEnum(SupportArticleStatus).default(SupportArticleStatus.draft),
});

export async function GET(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const q = request.nextUrl.searchParams.get('q') ?? '';
  const department = request.nextUrl.searchParams.get('department') ?? undefined;
  const staticArticles = getSupportArticlesForRole(auth.user.role, q, department);
  let managedArticles: unknown[] = [];
  try {
    managedArticles = await prisma.supportArticle.findMany({
      where: {
        status: 'published',
        ...(department ? { department: department as SupportTicketDepartment } : {}),
        ...(auth.user.role === 'admin' ? {} : { visibleToRoles: { has: auth.user.role } }),
        ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { excerpt: { contains: q, mode: 'insensitive' } }, { content: { contains: q, mode: 'insensitive' } }] } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
  } catch (error) {
    console.error('Support article lookup failed:', error);
  }
  return NextResponse.json({ success: true, data: [...managedArticles, ...staticArticles], source: managedArticles.length ? 'managed_and_catalogue' : 'catalogue' });
}

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['admin']);
  if (auth instanceof NextResponse) return auth;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  const article = await prisma.supportArticle.create({
    data: {
      ...parsed.data,
      authorId: auth.user.id,
      publishedAt: parsed.data.status === 'published' ? new Date() : null,
    },
  });
  return NextResponse.json({ success: true, data: article }, { status: 201 });
}
