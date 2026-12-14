import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { advanceOnboarding } from '@/lib/onboarding/profiles';

const schema = z.object({
  ownsProperties: z.boolean(),
  propertyCount: z.number().int().nonnegative().nullish(),
  portfolioCategories: z.array(z.string()).min(1),
  services: z.array(z.string()).min(1),
});

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['landlord']);
  if (authResult instanceof NextResponse) return authResult;
  try {
    const data = schema.parse(await request.json());
    if (!data.ownsProperties) data.propertyCount = 0;
    await prisma.landlordProfile.upsert({
      where: { userId: authResult.user.id },
      create: { userId: authResult.user.id, ...data },
      update: data,
    });
    await advanceOnboarding(authResult.user.id, authResult.user.role, 'landlordPortfolio');
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not save portfolio readiness.' },
      { status: 400 }
    );
  }
}
