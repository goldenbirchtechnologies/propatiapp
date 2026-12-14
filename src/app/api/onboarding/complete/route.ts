import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getOnboardingSnapshot, declarationEvent } from '@/lib/onboarding/status';
import { normalizeAgentOnboardingDetails } from '@/lib/onboarding/agent-details';

function agentApplicationReference() {
  const year = new Date().getUTCFullYear();
  return `PB-AG-${year}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

/**
 * POST /api/onboarding/complete
 * Finalises onboarding. The client's claim that it is done is never trusted —
 * every required step is re-checked against the user's own data.
 */
export async function POST(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const snapshot = await getOnboardingSnapshot(user.id);

    if (!snapshot) {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }

    if (
      !snapshot.canComplete ||
      (snapshot.role === 'landlord' &&
        snapshot.steps.some((step) => step.id !== 'landlordReview' && !step.done))
    ) {
      const remaining = snapshot.steps.filter((s) => !s.done).map((s) => s.id);
      return NextResponse.json(
        {
          success: false,
          error: 'INCOMPLETE',
          message: 'Finish every step before completing your profile.',
          remainingSteps: remaining,
        },
        { status: 400 }
      );
    }

    if (snapshot.role === 'landlord') {
      const body = await request.json().catch(() => null);
      if (
        !snapshot.landlordRevision ||
        body?.accurate !== true ||
        body?.terms !== true ||
        body?.privacy !== true
      )
        return NextResponse.json(
          { success: false, error: 'Confirm the declaration, terms and privacy policy.' },
          { status: 400 }
        );
      if (body.revision !== snapshot.landlordRevision)
        return NextResponse.json(
          {
            success: false,
            error: 'Your details changed. Reopen setup to review the latest version.',
          },
          { status: 409 }
        );
      if (!snapshot.steps.find((s) => s.id === 'landlordReview')?.done) {
        const verified = !snapshot.pending?.length;
        const status = verified ? ('completed' as const) : ('in_progress' as const);
        const completedAt = verified ? new Date() : null;
        const progress = {
          status,
          currentStep: verified ? 'complete' : 'landlordReview',
          completedAt,
        };
        await prisma.$transaction([
          prisma.userSecurityEvent.create({
            data: {
              userId: user.id,
              eventType: declarationEvent,
              metadata: {
                version: 1,
                accurate: true,
                terms: true,
                privacy: true,
                revision: snapshot.landlordRevision,
              },
            },
          }),
          prisma.user.update({
            where: { id: user.id },
            data: { onboardingStatus: status, onboardingCompletedAt: completedAt },
          }),
          prisma.userOnboarding.upsert({
            where: { userId: user.id },
            create: { userId: user.id, role: 'landlord', ...progress },
            update: progress,
          }),
        ]);
      }
      return NextResponse.json({
        success: true,
        data: { status: snapshot.pending?.length ? 'submitted' : 'verified' },
      });
    }

    if (!snapshot.required) {
      const existingReference =
        user.role === 'agent'
          ? await prisma.agentProfile.findUnique({
              where: { userId: user.id },
              select: { applicationReference: true },
            })
          : null;
      return NextResponse.json({
        success: true,
        data: {
          status: 'completed',
          applicationReference: existingReference?.applicationReference ?? null,
        },
      });
    }

    const applicationReference =
      user.role === 'agent'
        ? await prisma.$transaction(async (tx) => {
            const current = await tx.agentProfile.findUnique({
              where: { userId: user.id },
              select: { onboardingDetails: true, applicationReference: true },
            });
            const reference = current?.applicationReference ?? agentApplicationReference();
            const details = normalizeAgentOnboardingDetails(current?.onboardingDetails);
            details.review = {
              ...details.review,
              submittedAt: new Date().toISOString(),
              applicationReference: reference,
            };
            await tx.agentProfile.upsert({
              where: { userId: user.id },
              create: {
                userId: user.id,
                applicationReference: reference,
                onboardingDetails: details as never,
              },
              update: {
                applicationReference: reference,
                onboardingDetails: details as never,
              },
            });
            return reference;
          })
        : null;

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          onboardingStatus: 'completed',
          onboardingCompletedAt: new Date(),
          // A tenant's screening profile is complete once onboarding finishes.
          ...(user.role === 'tenant' ? { profileCompleted: true } : {}),
        },
      }),
      prisma.userOnboarding.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          role: user.role,
          status: 'completed',
          currentStep: 'complete',
          completedAt: new Date(),
        },
        update: {
          status: 'completed',
          currentStep: 'complete',
          completedAt: new Date(),
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: { status: 'completed', applicationReference },
    });
  } catch (error) {
    console.error('Onboarding complete error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
