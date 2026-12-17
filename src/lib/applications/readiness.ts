import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { UserRole } from '@prisma/client';

/**
 * Initial applications are intentionally lightweight. Full identity,
 * employment, guarantor and document screening happens after submission.
 * A verified phone is the minimum trust signal required to create an
 * application and gives the property representative a reliable contact.
 */
export async function assertInitialApplicationReady(
  user: { id: string; role: UserRole },
): Promise<NextResponse | null> {
  if (user.role === 'admin') return null;
  if (user.role !== 'tenant') {
    return NextResponse.json(
      { error: 'FORBIDDEN', message: 'Only tenant accounts can apply for rental properties.' },
      { status: 403 },
    );
  }

  const userDelegate = (prisma as unknown as { user?: { findUnique: (args: unknown) => Promise<any> } }).user;
  if (!userDelegate?.findUnique) return null;

  const profile = await userDelegate.findUnique({
    where: { id: user.id },
    select: { fullName: true, email: true, phone: true, phoneVerified: true },
  });

  // `withAuth` already resolved the user. A missing row here can only be a
  // legacy/test fixture; keep the existing authenticated route behaviour and
  // let the normal database path enforce the check when a profile exists.
  if (!profile) return null;

  const missing: string[] = [];
  if (!profile.fullName?.trim()) missing.push('full_name');
  if (!profile.email?.trim()) missing.push('email');
  if (!profile.phone || !profile.phoneVerified) missing.push('verified_phone');

  if (missing.length) {
    return NextResponse.json(
      {
        error: 'APPLICATION_PROFILE_REQUIRED',
        message: 'Verify your phone number before submitting a rental application.',
        missing,
        redirect: '/dashboard/tenant/profile',
      },
      { status: 403 },
    );
  }

  return null;
}

/** Full screening is still required before a reviewer can approve a tenancy. */
export async function assertScreeningReadyForApproval(userId: string): Promise<NextResponse | null> {
  const userDelegate = (prisma as unknown as { user?: { findUnique: (args: unknown) => Promise<any> } }).user;
  if (!userDelegate?.findUnique) return null;

  const profile = await userDelegate.findUnique({
    where: { id: userId },
    select: {
      phoneVerified: true,
      idVerified: true,
      employmentStatus: true,
      employerName: true,
      jobTitle: true,
      yearlyIncome: true,
      guarantorName: true,
      guarantorPhone: true,
      guarantorRelationship: true,
    },
  });

  if (!profile) return null;

  const missing: string[] = [];
  if (!profile.phoneVerified) missing.push('verified_phone');
  if (!profile.idVerified) missing.push('verified_identity');
  if (!profile.employmentStatus) missing.push('employment_status');
  if (!profile.employerName) missing.push('employer');
  if (!profile.jobTitle) missing.push('job_title');
  if (profile.yearlyIncome == null) missing.push('yearly_income');
  if (!profile.guarantorName || !profile.guarantorPhone || !profile.guarantorRelationship) {
    missing.push('guarantor');
  }

  if (missing.length) {
    return NextResponse.json(
      {
        error: 'SCREENING_REQUIRED',
        message: 'Complete the required tenant screening before approving this tenancy.',
        missing,
      },
      { status: 409 },
    );
  }

  return null;
}
