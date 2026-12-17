import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { emailSchema, phoneSchema } from '@/lib/validators';
import { withRateLimit, apiRateLimiter } from '@/lib/rate-limit';
import { renderContactEmail } from '@/lib/email/templates/enquiries';
import { sendEmail } from '@/lib/email/email-service';

const contactSchema = z.object({
  name: z.string().min(2, 'Name is too short'),
  email: emailSchema,
  phone: phoneSchema.optional().or(z.literal('')),
  subject: z.string().optional(),
  message: z.string().min(10, 'Message is too short'),
});

const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || process.env.SMTP_USER || 'support@propati.ng';

export async function POST(req: NextRequest) {
  const rate = await withRateLimit(req, apiRateLimiter);
  if (!rate.success) {
    return NextResponse.json({ success: false, error: 'Too many requests. Please try again shortly.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? 'Invalid input.' }, { status: 400 });
  }

  const { name, email, phone, subject, message } = parsed.data;
  const safeSubject = subject?.trim() ? subject.trim() : 'New contact form submission';

  const template = renderContactEmail({ name, email, phone, message, subject: safeSubject });

  try {
    await sendEmail({ to: SUPPORT_EMAIL, ...template });
  } catch (e) {
    console.error('[contact] sendEmail failed:', e);
    return NextResponse.json({ success: false, error: 'Could not send message. Please try again.' }, { status: 500 });
  }

  return NextResponse.json({ success: true, message: 'Message sent. Our team will respond within one business day.' });
}
