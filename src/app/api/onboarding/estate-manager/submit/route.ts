import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { buildSnapshot } from '@/app/api/onboarding/estate-manager/route';
import {
  getEstateManagerStageStates,
  normalizeEstateManagerDetails,
  type EstateManagerOnboardingDetails,
} from '@/lib/estate-manager/onboarding';

export async function POST(request: NextRequest) {
  const authResult = await withAuth(request, ['estate_manager']);
  if (authResult instanceof NextResponse) return authResult;
  const userId = authResult.user.id;

  try {
    const profile = await prisma.estateManagerProfile.findUnique({
      where: { userId },
      select: { onboardingDetails: true },
    });
    const details = normalizeEstateManagerDetails(profile?.onboardingDetails);
    const current = await buildSnapshot(userId);
    const stages = getEstateManagerStageStates(details, current.verification);
    const incomplete = stages.filter((stage) => !stage.complete);

    if (incomplete.length > 0) {
      return NextResponse.json(
        { success: false, error: `Complete ${incomplete[0].title} before submitting.` },
        { status: 400 },
      );
    }

    if (current.verification?.status === 'approved') {
      return NextResponse.json({ success: false, error: 'This business is already verified.' }, { status: 409 });
    }
    if (current.verification && ['pending', 'under_review'].includes(current.verification.status)) {
      return NextResponse.json({ success: false, error: 'This application is already under review.' }, { status: 409 });
    }

    const documents = [
      details.registrationCertificate,
      details.professionalCertificate,
      ...(details.authorityDocuments ?? []),
    ]
      .filter(Boolean)
      .map((document) => ({
        id: document!.id,
        name: document!.name,
        type: document!.type,
        status: 'submitted',
      }));

    const verificationData = {
      entityType: 'estate_manager',
      entityId: userId,
      // The legacy table predates conditional business structures. Individual
      // operators do not see or need a CAC field; this internal reference keeps
      // the existing table usable without inventing a registration number.
      cacNumber: details.cacNumber?.trim() || `IND-${userId}`,
      companyName: details.legalBusinessName || details.registeredBusinessName || null,
      contactEmail: details.businessEmail || null,
      contactPhone: details.businessPhone || null,
      address: details.operatingAddress || details.registeredOfficeAddress || null,
      documents: documents as Prisma.InputJsonValue,
      status: 'under_review' as const,
      submittedAt: new Date(),
      reviewedBy: null,
      reviewedAt: null,
      adminNotes: null,
    };

    const verification = current.verification
      ? await prisma.businessVerification.update({ where: { id: current.verification.id }, data: verificationData })
      : await prisma.businessVerification.create({ data: verificationData });

    const savedDetails: EstateManagerOnboardingDetails = {
      ...details,
      submittedAt: verification.submittedAt.toISOString(),
    };
    await prisma.estateManagerProfile.update({
      where: { userId },
      data: { onboardingDetails: savedDetails as Prisma.InputJsonValue },
    });

    return NextResponse.json({ success: true, data: await buildSnapshot(userId) });
  } catch (error) {
    console.error('[estate-manager-onboarding] submit failed:', error);
    return NextResponse.json({ success: false, error: 'We could not submit the application.' }, { status: 500 });
  }
}
