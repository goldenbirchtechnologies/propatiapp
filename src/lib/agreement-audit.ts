import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashCanonical } from '@/lib/legal-hash';

type AuditClient = typeof prisma | Prisma.TransactionClient;

export async function appendAgreementAuditEvent(
  client: AuditClient,
  input: {
    agreementId: string;
    actorId?: string | null;
    action: string;
    payload?: Record<string, unknown>;
    ipAddress?: string | null;
    userAgent?: string | null;
  }
) {
  const previous = await client.agreementAuditEvent.findFirst({
    where: { agreementId: input.agreementId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { eventHash: true },
  });
  const createdAt = new Date();
  const previousHash = previous?.eventHash ?? null;
  const payload = input.payload ?? {};
  const eventHash = hashCanonical({
    agreementId: input.agreementId,
    actorId: input.actorId ?? null,
    action: input.action,
    payload,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    previousHash,
    createdAt: createdAt.toISOString(),
  });

  return client.agreementAuditEvent.create({
    data: {
      agreementId: input.agreementId,
      actorId: input.actorId ?? null,
      action: input.action,
      payload: payload as Prisma.InputJsonValue,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      previousHash,
      eventHash,
      createdAt,
    },
  });
}

export async function verifyAgreementAuditChain(agreementId: string) {
  const events = await prisma.agreementAuditEvent.findMany({
    where: { agreementId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  let previousHash: string | null = null;
  for (const event of events) {
    const expected = hashCanonical({
      agreementId: event.agreementId,
      actorId: event.actorId,
      action: event.action,
      payload: event.payload,
      ipAddress: event.ipAddress,
      userAgent: event.userAgent,
      previousHash,
      createdAt: event.createdAt.toISOString(),
    });
    if (event.previousHash !== previousHash || event.eventHash !== expected) return false;
    previousHash = event.eventHash;
  }
  return true;
}
