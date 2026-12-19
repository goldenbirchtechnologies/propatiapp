import { activeSeatWhere } from '@/lib/domains/management';
import { quotaError } from '@/lib/plans';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { paginationSchema, createOrganisationSchema } from '@/lib/validators';
import { prisma } from '@/lib/prisma';
import { effectivePlan,syncPortfolio } from '@/lib/billing';
import { z } from 'zod';

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const searchParams = request.nextUrl.searchParams;
    const params = Object.fromEntries(searchParams.entries());
    const { page, limit, sort, order, ...filters } = paginationSchema.extend({
      status: z.enum(['active', 'inactive']).optional(),
    }).parse(params);

    const skip = (page - 1) * limit;
    const take = limit;

    const where = {
      OR: [{ ownerId: user.id }, { members: { some: { userId: user.id, ...activeSeatWhere } } }],
    };

    let orderBy: Record<string, string> = { createdAt: 'desc' };
    if (sort) {
      const sortField = sort.replace(/^[-+]/, '');
      const sortOrder = sort.startsWith('-') ? 'desc' : 'asc';
      orderBy = { [sortField]: sortOrder };
    }

    const [organisations, total] = await Promise.all([
      prisma.organisation.findMany({
        where,
        orderBy,
        skip,
        take,
        select: { id: true, name: true, ownerId: true, planTier: true, createdAt: true, updatedAt: true },
      }),
      prisma.organisation.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: organisations,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Orgs GET error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid query parameters', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager','admin']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const body = await request.json();
    const validated = createOrganisationSchema.parse(body);

    const organisation=await prisma.$transaction(async tx=>{
      const org=await tx.organisation.create({data:{...validated,ownerId:user.id,members:{create:{userId:user.id,role:'manager',status:'active',joinedAt:new Date()}}}})
      const plan=await effectivePlan(user.id,tx)
      if(plan)await syncPortfolio(tx,user.id,plan)
      return tx.organisation.findUniqueOrThrow({where:{id:org.id}})
    })
    return NextResponse.json({ success: true, data: organisation }, { status: 201 });
  } catch (error) {
    const limitResponse = quotaError(error);
    if (limitResponse) return limitResponse;
    console.error('Orgs POST error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Invalid request body', details: error }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
