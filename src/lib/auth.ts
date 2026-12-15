import { signupLanguage } from '@/i18n/config';

import { currentUser } from '@clerk/nextjs/server';
import { prisma } from './prisma';
import { UserRole } from '@prisma/client';
import { isAuthBypassEnabled, getBypassUser, resolveAuthUserId } from './auth-bypass';

// Roles a user may end up with via signup/onboarding. 'admin' is excluded on
// purpose: it can only be granted through the admin-guarded change-role route.
const SELF_ASSIGNABLE_ROLES: UserRole[] = ['landlord', 'tenant', 'agent', 'estate_manager'];


async function ensurePrismaUserFromClerk() {
  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const email = clerkUser.emailAddresses[0]?.emailAddress ?? '';
  // publicMetadata only. unsafeMetadata is writable by the end user from the
  // browser, so it must never determine authorization state. 'admin' is never
  // self-assignable; it is granted only through the admin-guarded route.
  // Role assignment comes only from server-controlled public metadata. The
  // client-writable unsafeMetadata field must never influence authorization.
  const claimedRole = clerkUser.publicMetadata?.role as UserRole | undefined;
  const role: UserRole =
    claimedRole && claimedRole !== 'admin' && SELF_ASSIGNABLE_ROLES.includes(claimedRole)
      ? claimedRole
      : 'tenant';
  const fullName = `${clerkUser.firstName ?? ''} ${clerkUser.lastName ?? ''}`.trim() || email;
  const phone = clerkUser.phoneNumbers[0]?.phoneNumber ?? null;

  // NOTE: `role` is deliberately absent here. This object is used for UPDATES of
  // existing users, and re-applying a metadata-derived role on every request
  // would clobber legitimate role changes and make any escalation sticky.
  const commonData = {
    email,
    fullName,
    avatarUrl: clerkUser.imageUrl,
    phone,
  };


  const byClerkId = await prisma.user.findUnique({ where: { clerkId: clerkUser.id } });
  if (byClerkId) {
    return prisma.user.update({ where: { clerkId: clerkUser.id }, data: commonData });
  }

  const byEmail = email ? await prisma.user.findFirst({ where: { email } }) : null;
  if (byEmail) {
    return prisma.user.update({ where: { id: byEmail.id }, data: { ...commonData, clerkId: clerkUser.id } });
  }

  return prisma.user.create({
    data: {
      clerkId: clerkUser.id,
      preferredLanguage: signupLanguage(clerkUser.unsafeMetadata),
      ...commonData,
      role,
      isActive: true,
      isBanned: false,
      onboardingRequired: true,
    },
  });
}

export async function getCurrentUser() {
  // Dev bypass (AUTH_BYPASS=*** → return the dev user directly.
  if (isAuthBypassEnabled()) {
    const bypassUser = await getBypassUser();
    if (bypassUser) return bypassUser;
  }

  try {
    const userId = await resolveAuthUserId();
    if (!userId) return null;

    let user = await prisma.user.findUnique({ where: { clerkId: userId } });

    if (!user) {
      user = await ensurePrismaUserFromClerk();
    }

    return user;
  } catch (error) {
    console.error('Error in getCurrentUser:', error);
    try {
      const clerkUser = await currentUser();
      if (!clerkUser) return null;
      console.error('getCurrentUser fallback: database unavailable, cannot resolve Prisma user id for', clerkUser.id);
      
      try {
        return await ensurePrismaUserFromClerk();
      } catch (provisionError) {
        console.error('getCurrentUser fallback provisioning failed:', provisionError);
        return null;
      }
    } catch {
      return null;
    }
  }
}

export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Unauthorized');
  }
  return user;
}

export async function requireRole(...roles: UserRole[]) {
  const user = await requireAuth();
  if (!roles.includes(user.role)) {
    throw new Error('Forbidden');
  }
  return user;
}

export async function getCurrentUserId() {
  // Dev bypass: return the dev user's clerkId so callers get a stable id.
  if (isAuthBypassEnabled()) {
    const bypassUser = await getBypassUser();
    if (bypassUser) return bypassUser.clerkId;
  }
  return resolveAuthUserId();
}

export async function syncClerkUser(clerkUser: Awaited<ReturnType<typeof currentUser>>) {
  if (!clerkUser) return null;

  const email = clerkUser.emailAddresses[0]?.emailAddress ?? '';
  const fullName = `${clerkUser.firstName ?? ''} ${clerkUser.lastName ?? ''}`.trim() || email;

  const existing = await prisma.user.findUnique({ where: { clerkId: clerkUser.id } });
  if (existing) {
    return prisma.user.update({
      where: { clerkId: clerkUser.id },
      data: {
        email,
        fullName,
        avatarUrl: clerkUser.imageUrl,
        phone: clerkUser.phoneNumbers[0]?.phoneNumber ?? null,
        updatedAt: new Date(),
      },
    });
  }

  const byEmail = email ? await prisma.user.findFirst({ where: { email } }) : null;
  if (byEmail) {
    return prisma.user.update({
      where: { id: byEmail.id },
      data: {
        clerkId: clerkUser.id,
        email,
        fullName,
        avatarUrl: clerkUser.imageUrl,
        phone: clerkUser.phoneNumbers[0]?.phoneNumber ?? null,
        updatedAt: new Date(),
      },
    });
  }

  const claimedRole = clerkUser.publicMetadata?.role as UserRole | undefined;
  const role: UserRole =
    claimedRole && claimedRole !== 'admin' && SELF_ASSIGNABLE_ROLES.includes(claimedRole)
      ? claimedRole
      : 'tenant';

  return prisma.user.create({
    data: {
      clerkId: clerkUser.id,
      preferredLanguage: signupLanguage(clerkUser.unsafeMetadata),
      email,
      fullName,
      avatarUrl: clerkUser.imageUrl,
      phone: clerkUser.phoneNumbers[0]?.phoneNumber ?? null,
      role,
      password: 'clerk_managed',
      isActive: true,
      onboardingRequired: true,
      onboardingStatus: 'not_started',
    },
  });
}

export function getRoleRedirectPath(role: UserRole): string {
  const paths: Record<UserRole, string> = {
    landlord: '/dashboard/landlord',
    tenant: '/dashboard/tenant',
    agent: '/dashboard/agent',
    admin: '/dashboard/admin',
    estate_manager: '/dashboard/estate-manager',
  };
  return paths[role] ?? '/dashboard/tenant';
}

export async function getCurrentUserWithProfile() {
  // Dev bypass (AUTH_BYPASS=*** → return the dev user (with profile) directly.
  if (isAuthBypassEnabled()) {
    const bypassUser = await getBypassUser();
    if (bypassUser) return bypassUser;
  }

  try {
    const userId = await resolveAuthUserId();
    if (!userId) return null;

    // Resolve the base user first. This is intentionally the same simple
    // lookup used by /api/auth/me. A relation/include failure must not turn a
    // valid Clerk session into a redirect to /sign-in.
    let baseUser = await prisma.user.findUnique({ where: { clerkId: userId } });

    if (!baseUser) {
      await ensurePrismaUserFromClerk();
      baseUser = await prisma.user.findUnique({ where: { clerkId: userId } });
    }

    if (!baseUser) return null;

    try {
      const profiledUser = await prisma.user.findUnique({
        where: { id: baseUser.id },
        include: {
          ownedOrganisations: true,
          orgMemberships: {
            where: { status: 'active' },
            include: { org: true },
          },
        },
      });

      return profiledUser ?? {
        ...baseUser,
        ownedOrganisations: [],
        orgMemberships: [],
      };
    } catch (profileError) {
      console.error('Profile relation lookup failed; continuing with base user:', profileError);
      return {
        ...baseUser,
        ownedOrganisations: [],
        orgMemberships: [],
      };
    }
  } catch (error) {
    console.error('Error in getCurrentUserWithProfile:', error);
    try {
      const clerkUser = await currentUser();
      if (!clerkUser) return null;
      console.error('getCurrentUserWithProfile fallback: database unavailable, cannot resolve Prisma user id for', clerkUser.id);
      
      try {
        const provisioned = await ensurePrismaUserFromClerk();
        if (!provisioned) return null;
        // ensurePrismaUserFromClerk() returns a bare User row. Callers of the
        // *WithProfile* variant index ownedOrganisations/orgMemberships
        // directly, so the fallback must still carry both relations — an
        // undefined array renders as "Cannot read properties of undefined".
        return {
          ...provisioned,
          ownedOrganisations: [],
          orgMemberships: [],
        };
      } catch (provisionError) {
        console.error('getCurrentUserWithProfile fallback provisioning failed:', provisionError);
        return null;
      }
    } catch {
      return null;
    }
  }
}
