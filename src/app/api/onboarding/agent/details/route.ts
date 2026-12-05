import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import {
  agentDetailsPatchSchema,
  normalizeAgentOnboardingDetails,
  type AgentOnboardingDetails,
} from '@/lib/onboarding/agent-details';

function stringList(value: Prisma.JsonValue | null): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/**
 * GET /api/onboarding/agent/details
 *
 * Returns the authenticated agent's own non-sensitive onboarding draft. Raw
 * identity values and payout account numbers are deliberately excluded; those
 * remain in the provider-owned/encrypted fields used by the save routes.
 */
export async function GET(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const [account, profile] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: { avatarUrl: true, profileBio: true },
      }),
      prisma.agentProfile.findUnique({ where: { userId: user.id } }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        details: normalizeAgentOnboardingDetails(profile?.onboardingDetails),
        profile: {
          legalName: profile?.legalName ?? '',
          businessPhone: profile?.businessPhone ?? '',
          corporateEmail: profile?.corporateEmail ?? '',
          homeAddress: profile?.homeAddress ?? '',
          avatarUrl: account?.avatarUrl ?? null,
          profileBio: account?.profileBio ?? '',
        },
        license: {
          board: profile?.board ?? '',
          licenseNumber: profile?.licenseNumber ?? '',
          isAgency: profile?.isAgency ?? false,
          agencyName: profile?.agencyName ?? '',
          agencyRegistrationNumber: profile?.agencyRegistrationNumber ?? '',
          indemnityPolicyNumber: profile?.indemnityPolicyNumber ?? '',
          indemnityExpiryDate: profile?.indemnityExpiryDate ?? '',
          codeOfConductConsent: profile?.codeOfConductConsent ?? false,
        },
        territory: {
          operationalTerritories: stringList(profile?.operationalTerritories ?? null),
          focusAreas: stringList(profile?.focusAreas ?? null),
          activeListingsCount: profile?.activeListingsCount ?? null,
        },
        services: stringList(profile?.services ?? null),
        settlement: {
          bankName: profile?.bankName ?? '',
          accountName: profile?.accountName ?? '',
          hasAccountNumber: Boolean(profile?.accountNumberEnc),
          commissionSplitPercent: profile?.commissionSplitPercent ?? null,
          subscriptionTier: profile?.subscriptionTier ?? '',
          primaryDeviceOs: profile?.primaryDeviceOs ?? 'android',
          crmNotes: profile?.crmNotes ?? '',
        },
        applicationReference: profile?.applicationReference ?? null,
      },
    });
  } catch (error) {
    console.error('Agent onboarding details load error:', error);
    return NextResponse.json(
      { success: false, error: 'Could not load your onboarding draft.' },
      { status: 500 },
    );
  }
}

/**
 * PATCH /api/onboarding/agent/details
 *
 * Saves one draft section at a time. The route merges against the stored
 * normalized object rather than accepting a whole replacement from the
 * browser, which prevents a stale tab from erasing another section.
 */
export async function PATCH(request: NextRequest) {
  const authResult = await withAuth(request, ['agent']);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const parsed = agentDetailsPatchSchema.parse(await request.json());
    const existing = await prisma.agentProfile.findUnique({
      where: { userId: user.id },
      select: { onboardingDetails: true },
    });
    const current = normalizeAgentOnboardingDetails(existing?.onboardingDetails);
    const next: AgentOnboardingDetails = {
      ...current,
      [parsed.section]: {
        ...current[parsed.section],
        ...parsed.data,
      },
    };

    const core: Prisma.AgentProfileUncheckedUpdateInput = {
      onboardingDetails: next as unknown as Prisma.InputJsonValue,
    };
    const createData: Prisma.AgentProfileUncheckedCreateInput = {
      userId: user.id,
      onboardingDetails: next as unknown as Prisma.InputJsonValue,
    };

    if (parsed.section === 'profile') {
      if (parsed.data.legalName?.trim()) {
        core.legalName = parsed.data.legalName.trim();
        createData.legalName = parsed.data.legalName.trim();
      }
      if (parsed.data.businessPhone?.trim()) {
        core.businessPhone = parsed.data.businessPhone.trim();
        createData.businessPhone = parsed.data.businessPhone.trim();
      }
      if (parsed.data.corporateEmail?.trim()) {
        core.corporateEmail = parsed.data.corporateEmail.trim();
        createData.corporateEmail = parsed.data.corporateEmail.trim();
      }
    }

    if (parsed.section === 'business') {
      const business = parsed.data;
      const isAgency =
        business.agentType === 'affiliated' || business.agentType === 'broker';
      const agencyName =
        business.agentType === 'affiliated'
          ? business.brokerageName?.trim() || null
          : business.registeredName?.trim() || business.tradingName?.trim() || null;
      const agencyRegistrationNumber =
        business.brokerageRegistration?.trim() || business.cacNumber?.trim() || null;
      core.isAgency = isAgency;
      core.agencyName = agencyName;
      core.agencyRegistrationNumber = agencyRegistrationNumber;
      createData.isAgency = isAgency;
      createData.agencyName = agencyName;
      createData.agencyRegistrationNumber = agencyRegistrationNumber;
    }

    if (parsed.section === 'services' && parsed.data.services.length > 0) {
      core.services = parsed.data.services as Prisma.InputJsonValue;
      createData.services = parsed.data.services as Prisma.InputJsonValue;
    }

    const profile = await prisma.agentProfile.upsert({
      where: { userId: user.id },
      create: createData,
      update: core,
    });

    if (parsed.section === 'profile' && parsed.data.biography !== undefined) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          profileBio: parsed.data.biography.trim() || null,
          agentBio: parsed.data.biography.trim() || null,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        section: parsed.section,
        details: normalizeAgentOnboardingDetails(profile.onboardingDetails),
        savedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Check the highlighted fields and try again.',
          details: error.errors,
        },
        { status: 400 },
      );
    }
    console.error('Agent onboarding details save error:', error);
    return NextResponse.json(
      { success: false, error: 'Your changes could not be saved.' },
      { status: 500 },
    );
  }
}

