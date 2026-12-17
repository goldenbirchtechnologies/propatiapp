import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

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

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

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
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://propati.ng";
  const profileUrl = `${appUrl}/agents/${agent.id}`;

  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;max-width:640px;margin:0 auto;color:#18181b">
      <p style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#006c49;margin:0 0 8px">PropatiBox agent enquiry</p>
      <h1 style="font-size:24px;line-height:1.25;margin:0 0 8px">New enquiry for ${escapeHtml(agentName)}</h1>
      <p style="font-size:14px;line-height:1.65;color:#52525b;margin:0 0 20px">This message was submitted through the verified agent directory.</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        <tr><td style="padding:8px;font-weight:600;width:130px;background:#f4f4f5">Name</td><td style="padding:8px">${escapeHtml(name)}</td></tr>
        <tr><td style="padding:8px;font-weight:600;background:#f4f4f5">Email</td><td style="padding:8px">${escapeHtml(email)}</td></tr>
        ${phone ? `<tr><td style="padding:8px;font-weight:600;background:#f4f4f5">Phone</td><td style="padding:8px">${escapeHtml(phone)}</td></tr>` : ""}
        <tr><td style="padding:8px;font-weight:600;background:#f4f4f5">Interest</td><td style="padding:8px">${escapeHtml(safeInterest)}</td></tr>
      </table>
      <div style="margin-top:18px;padding:14px;border:1px solid #e4e4e7;border-radius:10px;white-space:pre-wrap;font-size:14px;line-height:1.7">${escapeHtml(message)}</div>
      <p style="font-size:12px;line-height:1.6;color:#71717a;margin-top:18px">Reply directly to this client at ${escapeHtml(email)}. Agent profile: <a href="${profileUrl}">${profileUrl}</a></p>
    </div>
  `;

  const text = [
    `New enquiry for ${agentName}`,
    `Name: ${name}`,
    `Email: ${email}`,
    phone ? `Phone: ${phone}` : null,
    `Interest: ${safeInterest}`,
    "",
    message,
    "",
    `Agent profile: ${profileUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  const sent = await sendEmail({
    to: recipient,
    subject: `New PropatiBox enquiry for ${agentName}`,
    html,
    text,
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
