import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { renderAgentEnquiryEmail } from "@/lib/email/templates/enquiries";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { apiRateLimiter, withRateLimit } from "@/lib/rate-limit";
import { emailSchema, phoneSchema } from "@/lib/validators";

const enquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(120),
  email: emailSchema,
  phone: phoneSchema.optional().or(z.literal("")),
  interest: z.string().trim().max(120).optional(),
  message: z
    .string()
    .trim()
    .min(20, "Add a little more detail so the agent can respond usefully.")
    .max(2000, "Keep the enquiry under 2,000 characters."),
});

const SUPPORT_EMAIL =
  process.env.SUPPORT_EMAIL || process.env.SMTP_USER || "support@propati.ng";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const rate = await withRateLimit(request, apiRateLimiter);
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429 },
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Check the enquiry details and try again.",
      },
      { status: 400 },
    );
  }

  const now = new Date();
  const agent = await prisma.user.findFirst({
    where: {
      id,
      role: "agent",
      isActive: true,
      isBanned: false,
      agentApproved: true,
      licenses: {
        some: {
          status: "approved",
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
      },
    },
    select: {
      id: true,
      fullName: true,
      agentOnboardingProfile: {
        select: {
          legalName: true,
          corporateEmail: true,
          agencyName: true,
        },
      },
    },
  });

  if (!agent) {
    return NextResponse.json(
      { error: "This agent is not currently available." },
      { status: 404 },
    );
  }

  const { name, email, phone, interest, message } = parsed.data;
  const agentName =
    agent.agentOnboardingProfile?.legalName?.trim() || agent.fullName.trim();
  const recipient =
    agent.agentOnboardingProfile?.corporateEmail?.trim() || SUPPORT_EMAIL;
  const safeInterest = interest?.trim() || "General property enquiry";
  const sent = await sendEmail({
    to: recipient,
    ...renderAgentEnquiryEmail({ name, email, phone, message, interest: safeInterest, agentName, agentId: agent.id }),
  });

  if (!sent) {
    return NextResponse.json(
      { error: "The enquiry could not be sent. Please try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    message: "Enquiry sent.",
  });
}
