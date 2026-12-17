import { isLanguage, cookieOptions, languageCookie } from '@/i18n/config';
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { EmploymentStatus, EmploymentType, Prisma } from '@prisma/client';

export async function PATCH(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  // Owner-only profile updates. Role and other privileged columns are NOT
  // writable through this route; see the note beside `data` below.
  const { user } = authResult;

  try {
    const body = await request.json();

    const {
      fullName,
      displayName,
      phone,
      preferredLanguage,
      timeZone,
      profileBio,
      companyName,
      agentBio,
      agentAreas,
      employmentStatus,
      employmentType,
      employerName,
      jobTitle,
      yearlyIncome,
      profileCompleted,
    } = body;

    const data: Record<string, unknown> = {};

    // Role is deliberately NOT accepted here. This route authenticates the
    // caller as the resource owner, not as an admin, so allowing a role write
    // would let any user self-promote. Self-service role changes go through
    // POST /api/onboarding/role (which excludes admin); admin promotion is
    // admin-only via /api/admin/users/[id]/change-role.

    if (fullName !== undefined) {
      if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 120) {
        return NextResponse.json({ error: 'Full name must contain 2–120 characters.' }, { status: 400 });
      }
      data.fullName = fullName.trim();
    }
    if (displayName !== undefined) {
      if (displayName !== null && (typeof displayName !== 'string' || displayName.trim().length > 120)) {
        return NextResponse.json({ error: 'Display name must be 120 characters or fewer.' }, { status: 400 });
      }
      data.displayName = typeof displayName === 'string' ? displayName.trim() || null : null;
    }
    if (phone !== undefined) {
      const nextPhone = phone ? String(phone).trim() : null;
      if (nextPhone && !/^\+?[\d\s()-]{7,25}$/.test(nextPhone)) {
        return NextResponse.json({ error: 'Enter a valid phone number.' }, { status: 400 });
      }
      data.phone = nextPhone;
      const current = await prisma.user.findUnique({ where: { id: user.id }, select: { phone: true } });
      if (nextPhone !== current?.phone) data.phoneVerified = false;
    }
    if (preferredLanguage !== undefined) {
      if (!isLanguage(preferredLanguage)) return NextResponse.json({ error: 'Invalid language' }, { status: 400 });
      data.preferredLanguage = preferredLanguage;
    }
    if (timeZone !== undefined) {
      const nextTimeZone = String(timeZone).trim();
      if (!/^(Africa\/Lagos|Africa\/Accra|Europe\/London|America\/New_York|UTC)$/.test(nextTimeZone)) {
        return NextResponse.json({ error: 'Choose a supported time zone.' }, { status: 400 });
      }
      data.timeZone = nextTimeZone;
    }
    if (profileBio !== undefined) data.profileBio = profileBio ? String(profileBio) : null;
    // `?` guard matters: String(undefined) is the truthy "undefined", and
    // String(null) is "null" — both have been written to the column before.
    if (agentBio !== undefined) data.agentBio = agentBio ? String(agentBio).trim() || null : null;
    if (agentAreas !== undefined) data.agentAreas = agentAreas;
    if (companyName !== undefined) data.companyName = companyName ? String(companyName) : null;

    if (employmentStatus !== undefined) {
      const validStatuses: EmploymentStatus[] = [
        'employed', 'self_employed', 'business_owner', 'student', 'retired', 'unemployed',
      ];
      data.employmentStatus = validStatuses.includes(employmentStatus) ? (employmentStatus as EmploymentStatus) : null;
    }

    if (employmentType !== undefined) {
      const validTypes: EmploymentType[] = ['full_time', 'part_time', 'contract', 'freelance', 'internship'];
      data.employmentType = validTypes.includes(employmentType) ? (employmentType as EmploymentType) : null;
    }

    if (employerName !== undefined) data.employerName = employerName ? String(employerName) : null;
    if (jobTitle !== undefined) data.jobTitle = jobTitle ? String(jobTitle).trim() || null : null;
    if (yearlyIncome !== undefined) {
      const val = Number(yearlyIncome);
      data.yearlyIncome = Number.isFinite(val) && val > 0 ? BigInt(Math.floor(val)) : null;
    }

    if (profileCompleted === true) data.profileCompleted = true;

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: {
        id: true,
        role: true,
        fullName: true,
        displayName: true,
        phone: true,
        phoneVerified: true,
        preferredLanguage: true,
        timeZone: true,
        profileBio: true,
        agentBio: true,
        agentAreas: true,
        employmentStatus: true,
        employmentType: true,
        employerName: true,
        jobTitle: true,
        yearlyIncome: true,
        profileCompleted: true,
        updatedAt: true,
      },
    });

    const result = NextResponse.json({
      success: true,
      data: {
        ...updated,
        yearlyIncome: updated.yearlyIncome !== null ? Number(updated.yearlyIncome) : null,
      },
    });
    if (isLanguage(preferredLanguage)) result.cookies.set(languageCookie, preferredLanguage, cookieOptions);
    return result;
  } catch (error) {
    console.error('User profile PATCH error:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(', ')
        : String(error.meta?.target ?? '');
      if (target.includes('phone')) {
        return NextResponse.json({ error: 'That phone number is already in use.' }, { status: 409 });
      }
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const authResult = await withAuth(request);
  if (authResult instanceof NextResponse) return authResult;
  const { user } = authResult;

  try {
    const fullUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        clerkId: true,
        email: true,
        phone: true,
        role: true,
        fullName: true,
        displayName: true,
        preferredLanguage: true,
        timeZone: true,
        avatarUrl: true,
        emailVerified: true,
        ninVerified: true,
        phoneVerified: true,
        idVerified: true,
        idType: true,
        profileBio: true,
        profileCompleted: true,
        guarantorName: true,
        guarantorPhone: true,
        guarantorRelationship: true,
        employmentStatus: true,
        employmentType: true,
        employerName: true,
        jobTitle: true,
        yearlyIncome: true,
        incomeVerified: true,
        agentTier: true,
        agentApproved: true,
        agentBio: true,
        agentAreas: true,
        isActive: true,
        isBanned: true,
        createdAt: true,
        updatedAt: true,
        lastLogin: true,
        orgMemberships: {
          include: {
            org: {
              select: {
                id: true,
                name: true,
                planTier: true,
                maxUnits: true,
                maxSeats: true,
                ownerId: true,
                createdAt: true,
              },
            },
          },
        },
        ownedListings: {
          select: {
            id: true,
            title: true,
            status: true,
            verificationTier: true,
            area: true,
            state: true,
            price: true,
            listingType: true,
            createdAt: true,
            images: { where: { isCover: true }, take: 1 },
          },
        },
        tenantAgreements: {
          select: {
            id: true,
            type: true,
            status: true,
            startDate: true,
            endDate: true,
            rentAmount: true,
            listing: { select: { id: true, title: true, area: true } },
          },
        },
        landlordAgreements: {
          select: {
            id: true,
            type: true,
            status: true,
            startDate: true,
            endDate: true,
            rentAmount: true,
            listing: { select: { id: true, title: true, area: true } },
          },
        },
        sentTransactions: {
          select: {
            id: true,
            type: true,
            status: true,
            amount: true,
            createdAt: true,
            listing: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        receivedTransactions: {
          select: {
            id: true,
            type: true,
            status: true,
            amount: true,
            createdAt: true,
            listing: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        raisedTickets: {
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            category: true,
            createdAt: true,
            listing: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        notifications: {
          where: { read: false },
          select: {
            id: true,
            type: true,
            title: true,
            body: true,
            createdAt: true,
            data: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!fullUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Format transactions. Amount is a BigInt column, which JSON.stringify
    // throws on ("Do not know how to serialize a BigInt"), so drop the raw
    // value and send the Number the client actually renders.
    const formatTransaction = (txn: Record<string, unknown>) => {
      const { amount, ...rest } = txn;
      const naira = Number(amount) / 100;
      return {
        ...rest,
        amount: naira,
        amountFormatted: naira.toLocaleString('en-NG', {
          style: 'currency',
          currency: 'NGN',
          minimumFractionDigits: 0,
        }),
      };
    };

    // yearlyIncome is a BigInt column too — same serialization hazard, and it
    // is inside NGN so no kobo division applies here.
    const { yearlyIncome, ...restOfUser } = fullUser;

    return NextResponse.json({
      success: true,
      data: {
        ...restOfUser,
        yearlyIncome: yearlyIncome === null ? null : Number(yearlyIncome),
        sentTransactions: fullUser.sentTransactions.map(formatTransaction),
        receivedTransactions: fullUser.receivedTransactions.map(formatTransaction),
        unreadNotificationsCount: fullUser.notifications.length,
      },
    });
  } catch (error) {
    console.error('User profile GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
