import { z } from 'zod';
import type { PartnerRequestStatus } from '@prisma/client';

export const industries = ['agent', 'manager', 'landlord', 'lender', 'builder', 'advertiser'] as const;
export type Industry = typeof industries[number];

export const programmes = {
  agent: { role: 'agent', goals: ['listHomes', 'findClients', 'growAgency'] },
  manager: { role: 'estate_manager', goals: ['fillUnits', 'manageEstate', 'collectRent'] },
  landlord: { role: 'landlord', goals: ['findTenants', 'collectRent', 'manageRepairs'] },
  lender: { role: null, goals: ['mortgages', 'financeProjects', 'referrals'] },
  builder: { role: null, goals: ['launchProject', 'sellUnits', 'findAgents'] },
  advertiser: { role: null, goals: ['localAds', 'brandCampaign', 'sponsorship'] },
} as const;
export type Goal = typeof programmes[Industry]['goals'][number];

export const industrySchema = z.enum(industries);
export function validGoal(industry: Industry, goal: string): goal is Goal {
  return programmes[industry].goals.some(option => option === goal);
}

const email = z.string().trim().email().max(254).toLowerCase();
export const referenceSchema = z.string().trim().toUpperCase().regex(/^PB-[0-9A-F]{16}$/);
export const trackingSchema = z.object({ reference: referenceSchema, email }).strict();
export const requestSchema = z.object({
  submissionId: z.string().uuid(),
  industry: industrySchema,
  goal: z.string().max(40),
  location: z.string().trim().min(2).max(100),
  name: z.string().trim().min(2).max(100),
  email,
  language: z.enum(['en', 'ha', 'ig', 'yo']).default('en'),
  company: z.string().trim().max(120),
  message: z.string().trim().max(1000),
}).strict().refine(input => validGoal(input.industry, input.goal), { path: ['goal'] });

export const statuses = ['received', 'reviewing', 'contacted', 'closed'] as const satisfies readonly PartnerRequestStatus[];
export const statusSchema = z.enum(statuses);
export const statusChangeSchema = z.object({
  reference: referenceSchema,
  current: statusSchema,
  status: statusSchema,
}).strict().refine(input => input.current !== input.status);

export type PartnerReceipt = {
  reference: string;
  status: PartnerRequestStatus;
  updatedAt: string;
};
