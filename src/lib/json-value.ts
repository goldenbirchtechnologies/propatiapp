import { z } from 'zod';
import type { Prisma } from '@prisma/client';

export const jsonValueSchema: z.ZodType<Prisma.JsonValue> = z.lazy(() =>
  z.union([z.string(), z.number().finite(), z.boolean(), z.null(), z.array(jsonValueSchema), z.record(jsonValueSchema)]),
);
export const jsonObjectSchema = z.record(jsonValueSchema);
