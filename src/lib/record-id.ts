import { z } from 'zod';

/** Current Prisma records use CUIDs. Older records can have UUIDs. */
export const recordIdSchema = z.union([
  z.string().cuid('Invalid ID format'),
  z.string().uuid('Invalid ID format'),
]);

export function isRecordId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(id) && recordIdSchema.safeParse(id).success;
}
