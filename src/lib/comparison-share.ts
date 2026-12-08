import 'server-only';
import { createHash } from 'node:crypto';
import { prisma } from '@/lib/prisma';

export const hashComparisonToken = (token: string) => createHash('sha256').update(token).digest('hex');
export async function resolveComparisonShare(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const share = await prisma.comparisonShare.findUnique({ where: { tokenHash: hashComparisonToken(token) } });
  if (!share || share.revokedAt || (share.expiresAt && share.expiresAt <= new Date())) return null;
  return share;
}
