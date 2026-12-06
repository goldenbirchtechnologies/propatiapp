import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { UserRole as Role } from '@prisma/client';
import { resolveAuthUserId } from '@/lib/auth-bypass';
import { matchesAgentPermission } from '@/lib/agent-permissions';

export interface AuthenticatedRequest extends NextRequest {
  user: {
    id: string;
    clerkId: string;
    email: string;
    role: Role;
    fullName: string;
  };
}

export async function withAuth(
  request: NextRequest,
  allowedRoles?: Role[]
): Promise<{ user: AuthenticatedRequest['user'] } | NextResponse> {
  let userId: string | undefined;
  try {
    // Dev bypass (AUTH_BYPASS=*** returns the dev user's clerkId instead
    // of a real session id; the clerkId lookup below resolves the dev user.
    const resolvedId = await resolveAuthUserId();
    userId = resolvedId ?? undefined;
  } catch (error) {
    console.error('Clerk auth() failed:', error);
    return NextResponse.json({ error: 'AUTH_UNAVAILABLE' }, { status: 503 });
  }

  if (!userId) {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  let user: { id: string; clerkId: string; email: string; role: Role; fullName: string; isActive: boolean; isBanned: boolean } | null;
  try {
    user = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: {
        id: true,
        clerkId: true,
        email: true,
        role: true,
        fullName: true,
        isActive: true,
        isBanned: true,
      },
    });
  } catch (error) {
    console.error('Database user lookup failed:', error);
    return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
  }

  if (!user) {
    return NextResponse.json({ error: 'USER_NOT_FOUND' }, { status: 404 });
  }

  if (!user.isActive || user.isBanned) {
    return NextResponse.json({ error: 'ACCOUNT_DISABLED' }, { status: 403 });
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }

  return {
    user: {
      id: user.id,
      clerkId: user.clerkId,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    },
  };
}

export function requireRole(allowedRoles: Role[]) {
  return async (request: NextRequest) => {
    return withAuth(request, allowedRoles);
  };
}

export const requireAdmin = requireRole(['admin']);
export const requireAgent = requireRole(['agent', 'admin']);
export const requireEstateManager = requireRole(['estate_manager', 'admin']);
export const requireLandlord = requireRole(['landlord', 'admin']);
export const requireTenant = requireRole(['tenant', 'admin']);

/**
 * Blocks admin-only fields from self-update routes. Intended for use in
 * PATCH routes where the caller authenticates as the resource owner but must
 * not be able to promote themselves or mutate privileged columns.
 */
export function isAdminWriteGate(request: NextRequest): NextResponse | null {
  throw new Error(
    'Admin-only mutation blocked: caller authenticated as owner, not admin. '
    + 'Use a route guarded by requireAdmin for privileged field writes.'
  );
}

// Helper to create standardized API responses
export function successResponse<T>(data: T, message?: string) {
  return NextResponse.json({ success: true, data, message });
}

export function errorResponse(message: string | unknown, status = 400, details?: unknown) {
  return NextResponse.json({ success: false, error: message, details, statusCode: status }, { status });
}

export function paginatedResponse<T>(
  data: T[],
  page: number,
  limit: number,
  total: number
) {
  return NextResponse.json({
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  });
}

export async function requireAgentPermission(
  user: AuthenticatedRequest['user'],
  listingId: string,
  permission?: string
): Promise<NextResponse | { allowed: true }> {
  if (user.role === 'admin') {
    return { allowed: true };
  }

  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      OR: [
        {
          assignments: {
            some: {
              agentId: user.id,
              status: 'active',
              OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
              AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
            },
          },
        },
        {
          property: {
            agentAssignments: {
              some: {
                agentId: user.id,
                status: 'active',
                OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
                AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
              },
            },
          },
        },
        {
          space: {
            property: {
              agentAssignments: {
                some: {
                  agentId: user.id,
                  status: 'active',
                  OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
                  AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
                },
              },
            },
          },
        },
      ],
    },
    select: {
      id: true,
      assignments: {
        where: {
          agentId: user.id,
          status: 'active',
          OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
          AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
        },
        select: { permissions: true, unitIds: true, scope: true },
      },
      property: {
        select: {
          agentAssignments: {
            where: {
              agentId: user.id,
              status: 'active',
              OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
              AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
            },
            select: { permissions: true, unitIds: true, scope: true },
          },
        },
      },
      space: {
        select: {
          property: {
            select: {
              agentAssignments: {
                where: {
                  agentId: user.id,
                  status: 'active',
                  OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }],
                  AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }],
                },
                select: { permissions: true, unitIds: true, scope: true },
              },
            },
          },
        },
      },
    },
  });

  if (!listing) {
    return NextResponse.json(
      { error: 'FORBIDDEN: No agent access to this listing' },
      { status: 403 }
    );
  }

  if (permission) {
    const delegatedAssignments = [
      ...listing.assignments,
      ...(listing.property?.agentAssignments ?? []),
      ...(listing.space?.property.agentAssignments ?? []),
    ];
    const permissions = delegatedAssignments.flatMap((assignment) =>
      Array.isArray(assignment.permissions)
        ? assignment.permissions.filter((value): value is string => typeof value === 'string')
        : []
    );
    if (!matchesAgentPermission(permissions, permission)) {
      return NextResponse.json(
        { error: `FORBIDDEN: Missing agent permission ${permission}` },
        { status: 403 }
      );
    }
  }

  return { allowed: true };
}

export async function getAgentAccessibleListingIds(userId: string) {
  const now = new Date();
  const assignments = await prisma.agentAssignment.findMany({
    where: {
      agentId: userId,
      status: 'active',
      OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
      AND: [{ OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: now } }] }],
    },
    select: {
      listingId: true,
    },
  });

  return assignments.map((a) => a.listingId);
}
