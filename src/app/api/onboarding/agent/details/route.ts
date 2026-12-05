import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import {
  agentDetailsBulkPatchSchema,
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
    const body = await request.json();
    const patches = body?.sections
      ? agentDetailsBulkPatchSchema.parse(body).sections
      : [agentDetailsPatchSchema.parse(body)];
    const existing = await prisma.agentProfile.findUnique({
      where: { userId: user.id },
      select: { onboardingDetails: true },
    });
    const current = normalizeAgentOnboardingDetails(existing?.onboardingDetails);
    const next: AgentOnboardingDetails = { ...current };
    for (const patch of patches) {
      (next as unknown as Record<string, unknown>)[patch.section] = {
        ...(next[patch.section] as object),
        ...(patch.data as object),
      };
    }

    const core: Prisma.AgentProfileUncheckedUpdateInput = {
      onboardingDetails: next as unknown as Prisma.InputJsonValue,
    };
    const createData: Prisma.AgentProfileUncheckedCreateInput = {
      userId: user.id,
      onboardingDetails: next as unknown as Prisma.InputJsonValue,
    };

    const profilePatch = patches.find((patch) => patch.section === 'profile');
    if (profilePatch?.section === 'profile') {
      if (profilePatch.data.legalName?.trim()) {
        core.legalName = profilePatch.data.legalName.trim();
        createData.legalName = profilePatch.data.legalName.trim();
      }
      if (profilePatch.data.businessPhone?.trim()) {
        core.businessPhone = profilePatch.data.businessPhone.trim();
        createData.businessPhone = profilePatch.data.businessPhone.trim();
      }
      if (profilePatch.data.corporateEmail?.trim()) {
        core.corporateEmail = profilePatch.data.corporateEmail.trim();
        createData.corporateEmail = profilePatch.data.corporateEmail.trim();
      }
    }

    const businessPatch = patches.find((patch) => patch.section === 'business');
    if (businessPatch?.section === 'business') {
      const business = businessPatch.data;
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

    const servicesPatch = patches.find((patch) => patch.section === 'services');
    if (servicesPatch?.section === 'services' && servicesPatch.data.services.length > 0) {
      core.services = servicesPatch.data.services as Prisma.InputJsonValue;
      createData.services = servicesPatch.data.services as Prisma.InputJsonValue;
    }

    const profile = await prisma.agentProfile.upsert({
      where: { userId: user.id },
      create: createData,
      update: core,
    });

    if (profilePatch?.section === 'profile' && profilePatch.data.biography !== undefined) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          profileBio: profilePatch.data.biography.trim() || null,
          agentBio: profilePatch.data.biography.trim() || null,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        sections: patches.map((patch) => patch.section),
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

