import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { clerkClient } from '@clerk/nextjs/server';
import { Prisma } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { deleteFromCloudinary } from '@/lib/cloudinary';

const PRIVATE_CLOUDINARY_REFERENCE = /^private:cloudinary:(.+):([a-z0-9]+)$/i;

/**
 * Erases direct identifiers while preserving records that must remain for a
 * legal, financial, fraud-prevention, or dispute-retention obligation.
 */
export async function POST(request: NextRequest) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => null) as { confirm?: boolean } | null;
  if (body?.confirm !== true) {
    return NextResponse.json({ error: 'Send {"confirm":true} to request account deletion.' }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: auth.user.id }, select: { id: true, clerkId: true } });
  if (!user) return NextResponse.json({ error: 'USER_NOT_FOUND' }, { status: 404 });
  const deletionToken = randomUUID();
  const [legalHoldDocuments, agreements, documents, clerk] = await Promise.all([
    prisma.document.count({ where: { uploadedById: user.id, legalHold: true } }),
    prisma.agreement.count({ where: { OR: [{ landlordId: user.id }, { tenantId: user.id }, { agentId: user.id }], status: { in: ['fully_signed', 'terminated', 'expired'] } } }),
    prisma.document.findMany({ where: { uploadedById: user.id, legalHold: false }, select: { url: true } }),
    clerkClient(),
  ]);
  let storageCleanupPending = false;
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    const privateIds = documents.flatMap(({ url }) => {
      const match = PRIVATE_CLOUDINARY_REFERENCE.exec(url);
      return match ? [match[1]] : [];
    });
    await Promise.all(privateIds.map((publicId) => deleteFromCloudinary(publicId).catch(() => { storageCleanupPending = true; })));
  } else if (documents.some(({ url }) => PRIVATE_CLOUDINARY_REFERENCE.test(url))) {
    storageCleanupPending = true;
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        email: `deleted_${deletionToken}@deleted.local`,
        phone: null,
        fullName: 'Deleted user',
        displayName: null,
        avatarUrl: null,
        password: null,
        ninEncrypted: null,
        ninHash: null,
        ninVerified: false,
        bvnEncrypted: null,
        idNumberEnc: null,
        idNumberHash: null,
        idVerified: false,
        idDocUrl: null,
        phoneVerified: false,
        employerName: null,
        jobTitle: null,
        yearlyIncome: null,
        incomeVerified: false,
        profileBio: null,
        guarantorName: null,
        guarantorPhone: null,
        guarantorRelationship: null,
        addressLine1: null,
        addressLine2: null,
        city: null,
        pushSubscription: Prisma.JsonNull,
        isActive: false,
        isBanned: false,
        banReason: 'Account deleted under data-subject request',
      },
    }),
    prisma.phoneOtp.deleteMany({ where: { userId: user.id } }),
    prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
    prisma.passwordReset.deleteMany({ where: { userId: user.id } }),
    prisma.userKyc.deleteMany({ where: { userId: user.id } }),
    prisma.verifiedCredential.deleteMany({ where: { userId: user.id } }),
    prisma.userTrustedDevice.deleteMany({ where: { userId: user.id } }),
    prisma.userMfa.deleteMany({ where: { userId: user.id } }),
  ]);

  try {
    await clerk.users.deleteUser(user.clerkId);
  } catch (error) {
    console.error('[privacy deletion] Clerk deletion failed after local anonymisation', error);
    return NextResponse.json({ error: 'Local data was anonymised, but identity-provider deletion needs operator retry.', retainedRecords: { legalHoldDocuments, agreements }, storageCleanupPending }, { status: 503 });
  }
  return NextResponse.json({ success: true, retainedRecords: { legalHoldDocuments, agreements }, storageCleanupPending, completedAt: new Date().toISOString() }, { status: 202 });
}
