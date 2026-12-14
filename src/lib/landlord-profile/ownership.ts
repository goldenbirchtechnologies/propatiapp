import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { LandlordOwnerProfilePatch } from './schemas';

export async function syncOwnerSubject(
  userId: string,
  parsed: LandlordOwnerProfilePatch,
  db: Prisma.TransactionClient = prisma
) {
  const type = parsed.legalEntityType;
  if (!type || !parsed.legalName?.trim()) return;
  // Legacy clients can still save a draft but must never erase accepted shares.
  if (type === 'joint' && !parsed.coOwners?.length) return;
  const owners = type === 'joint' ? (parsed.coOwners ?? []) : [];
  const primary = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { idVerified: true },
  });
  const name = (
    type === 'company' ? parsed.companyName || parsed.legalName : parsed.legalName
  ).trim();
  const fullName = (
    type === 'company' ? parsed.representativeName || parsed.legalName : parsed.legalName
  ).trim();
  const registrationNumber = type === 'company' ? parsed.companyRegistrationNumber?.trim() : null;
  const where = { primaryUserId_type: { primaryUserId: userId, type } };
  const previous = await db.legalSubject.findUnique({ where, include: { members: true } });
  const main = previous?.members.find((m) => m.userId === userId);
  const others = previous?.members.filter((m) => m.role === 'owner' && m.userId !== userId) ?? [];
  const same =
    previous?.status !== 'rejected' &&
    previous?.name === name &&
    previous.registrationNumber === registrationNumber &&
    main?.fullName === fullName &&
    (type !== 'joint' ||
      (others.length === owners.length &&
        owners.every((o) =>
          others.some(
            (m) =>
              m.email === o.email &&
              m.fullName === o.fullName &&
              Number(m.ownershipPercent) === o.ownershipPercent
          )
        )));
  const status = type === 'individual' && primary.idVerified ? 'approved' : 'pending_verification';
  const subject = await db.legalSubject.upsert({
    where,
    create: { type, name, primaryUserId: userId, registrationNumber, status },
    update: { name, registrationNumber, ...(!same ? { status } : {}) },
  });
  const data = {
    fullName,
    userId,
    role: type === 'company' ? 'representative' : 'owner',
    ownershipPercent:
      type === 'joint'
        ? (10000 - owners.reduce((sum, o) => sum + Math.round(o.ownershipPercent * 100), 0)) / 100
        : null,
    status: primary.idVerified ? 'verified' : 'pending_verification',
    verifiedAt: primary.idVerified ? (main?.verifiedAt ?? new Date()) : null,
  };
  if (main) await db.legalSubjectMember.update({ where: { id: main.id }, data });
  else await db.legalSubjectMember.create({ data: { ...data, subjectId: subject.id } });
  if (type === 'joint' && !same) {
    // A new ownership split requires fresh consent from every participant.
    await db.legalSubjectMember.deleteMany({ where: { id: { in: others.map((m) => m.id) } } });
    if (owners.length)
      await db.legalSubjectMember.createMany({
        data: owners.map((o) => ({
          ...o,
          subjectId: subject.id,
          role: 'owner',
          status: 'invited',
        })),
      });
  }
  await db.userPaystackAccount.updateMany({
    where: { userId },
    data: { legalSubjectId: subject.id },
  });
}
