import { z } from 'zod';
import { emailSchema, phoneSchema } from '@/lib/validators';

const optionalText = (max: number) => z.string().max(max).optional().nullable();

const optionalEmail = z
  .union([z.literal(''), emailSchema])
  .optional()
  .nullable();

const optionalPhone = z
  .union([
    z.literal(''),
    z
      .string()
      .transform((value) => value.replace(/[\s-]/g, ''))
      .pipe(phoneSchema),
  ])
  .optional()
  .nullable();

export const landlordOwnerProfilePatchSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    channels: z.object({ email: z.boolean(), sms: z.boolean(), whatsapp: z.boolean() }).optional(),
    emergency: z
      .object({
        name: z.string().trim().min(2).max(120),
        relationship: z.string().trim().min(1).max(80),
        phone: z
          .string()
          .transform((v) => v.replace(/[\s-]/g, ''))
          .pipe(phoneSchema),
      })
      .optional(),
    coOwners: z
      .array(
        z.object({
          fullName: z
            .string()
            .trim()
            .min(2)
            .max(120)
            .regex(/^[^;]+$/),
          email: z.string().trim().toLowerCase().email().max(200),
          ownershipPercent: z.coerce.number().positive().lt(100).multipleOf(0.01),
        })
      )
      .min(1)
      .max(20)
      .optional(),
    legalEntityType: z.enum(['individual', 'joint', 'company']).optional().nullable(),
    legalName: optionalText(200),
    jointOwnerNames: optionalText(1000),
    jointOwnerEmails: optionalText(1000),
    companyName: optionalText(200),
    companyRegistrationNumber: optionalText(40),
    companyAddress: optionalText(300),
    representativeName: optionalText(120),
    representativePhone: optionalPhone,
    representativeEmail: optionalEmail,

    primaryPhone: optionalPhone,
    contactEmail: optionalEmail,
    mailingAddress: optionalText(300),
    countryCode: optionalText(2),
    stateRegion: optionalText(80),
    city: optionalText(80),
    streetAddress: optionalText(200),
    postalCode: optionalText(20),

    taxIdType: z.enum(['tin', 'nin', 'other']).optional().nullable(),
    taxNumber: optionalText(30),
    taxJurisdiction: optionalText(120),

    managementFeeType: z.enum(['percentage', 'fixed']).optional().nullable(),
    managementFeeValue: z.number().int().min(0).max(1_000_000).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (
      v.legalEntityType === 'company' &&
      ![
        v.companyName,
        v.companyRegistrationNumber,
        v.companyAddress,
        v.representativeName,
        v.representativeEmail,
        v.representativePhone,
      ].every((x) => x?.trim())
    )
      issue('Complete the company and representative details.');
    if (v.legalEntityType === 'joint') {
      const owners = v.coOwners ?? [];
      if (!owners.length || new Set(owners.map((x) => x.email)).size !== owners.length)
        issue('Give each co-owner a different email address.');
      if (owners.reduce((n, x) => n + Math.round(x.ownershipPercent * 100), 0) >= 10000)
        issue('Your share must be greater than zero.');
    }
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'No changes to save',
  });

export const landlordDocumentCategorySchema = z.enum([
  'government_id',
  'authority',
  'company_registration',
  'joint_ownership',
  'tax_document',
  'ownership_evidence',
  'supporting',
]);

export const landlordPhoneVerifySchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the six-digit code'),
});

export type LandlordOwnerProfilePatch = z.infer<typeof landlordOwnerProfilePatchSchema>;
