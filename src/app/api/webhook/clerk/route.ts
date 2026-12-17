import { signupLanguage } from '@/i18n/config';
import { WebhookEvent } from '@clerk/nextjs/server';
import type { UserJSON, DeletedObjectJSON } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { Webhook } from 'svix';
import { prisma } from '@/lib/prisma';
import { UserRole } from '@prisma/client';
import { sendBrandedEmailToUser } from '@/lib/email/event-delivery';
import { renderWelcomeEmail } from '@/lib/email/templates/welcome';

const webhookSecret = process.env.CLERK_WEBHOOK_SECRET;

export async function POST(request: NextRequest) {
  if (!webhookSecret) {
    console.error('CLERK_WEBHOOK_SECRET is not set');
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
  }

  const svixId = request.headers.get('svix-id');
  const svixTimestamp = request.headers.get('svix-timestamp');
  const svixSignature = request.headers.get('svix-signature');
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: 'Missing webhook signature headers' }, { status: 400 });
  }

  let event: WebhookEvent;
  try {
    const rawBody = await request.text();
    event = new Webhook(webhookSecret).verify(rawBody, {
      'svix-id': svixId,
      'svix-timestamp': svixTimestamp,
      'svix-signature': svixSignature,
    }) as WebhookEvent;
  } catch (error) {
    console.error('Clerk webhook signature verification failed:', error);
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  const eventType = event.type;

  if (eventType.startsWith('user.created')) {
    const clerkUser = event.data as UserJSON;
    const clerkId = String(clerkUser.id);
    const primaryEmail = clerkUser.email_addresses?.find((email) => email.id === clerkUser.primary_email_address_id)?.email_address || clerkUser.email_addresses?.[0]?.email_address;
    const fullName = [clerkUser.first_name, clerkUser.last_name].filter(Boolean).join(' ');

    const publicRole = (clerkUser.public_metadata?.role as string | undefined) || undefined;
    const rawRole = publicRole || 'tenant';
    const allowedRoles = ['landlord', 'tenant', 'agent', 'estate_manager'] as const;
    // Account roles come from server-controlled public metadata only. Admin
    // promotion is handled by the admin route and is never granted at signup.
    const role: UserRole = allowedRoles.includes(rawRole as (typeof allowedRoles)[number])
      ? (rawRole as UserRole)
      : UserRole.tenant;

    // Clerk retries webhooks. Only the first durable user creation should
    // trigger the welcome message, otherwise a retry becomes a duplicate.
    const existingUser = await prisma.user.findUnique({
      where: { clerkId },
      select: { id: true },
    });

    const created = await prisma.user.upsert({
      where: { clerkId },
      update: {
        email: primaryEmail || undefined,
        fullName: fullName || undefined,
        phone: clerkUser.phone_numbers?.[0]?.phone_number || null,
        role,
      },
      create: {
        clerkId,
        preferredLanguage: signupLanguage(clerkUser.unsafe_metadata),
        email: primaryEmail || `${clerkId}@clerk.local`,
        // '' is a valid non-null value on a @unique column, so two phone-less
        // signups collide on the unique index. Store null instead.
        phone: clerkUser.phone_numbers?.[0]?.phone_number || null,
        fullName: fullName || clerkId,
        role,
        onboardingRequired: true,
      },
      select: { id: true, email: true },
    });

    // Create internal wallet
    await prisma.wallet.upsert({
      where: { userId: created.id },
      update: {},
      create: { userId: created.id, currency: 'NGN', balance: 0 },
    });

    if (!existingUser) {
      await sendBrandedEmailToUser({
        userId: created.id,
        type: 'system',
        email: renderWelcomeEmail({
          name: fullName || clerkId,
          role: role as string,
        }),
      });
    }

    // Paystack customer and dedicated account are deliberately NOT created here.
    //
    // Signup only has Clerk's self-reported names, and a dedicated account is
    // minted once: creating it now would tie a permanent account number to an
    // unverified name, and Paystack will not issue one without a validated BVN
    // anyway. Provisioning happens in `syncPaystackCustomerFromKyc`, once Dojah
    // has confirmed the identity, which is also what the webhook retry path and
    // the verification route call.

    console.log(`Created user in Prisma: ${clerkId} (${created.email})`);
    return NextResponse.json({ received: true });
  }

  if (eventType === 'user.updated') {
    const clerkUser = event.data as UserJSON;
    const clerkId = String(clerkUser.id);
    const primaryEmail = clerkUser.email_addresses?.find((email) => email.id === clerkUser.primary_email_address_id)?.email_address || clerkUser.email_addresses?.[0]?.email_address;
    const fullName = [clerkUser.first_name, clerkUser.last_name].filter(Boolean).join(' ');
    await prisma.user.update({ where: { clerkId }, data: { email: primaryEmail || clerkId, fullName: fullName || clerkId } });
    console.log(`Updated user in Prisma: ${clerkId}`);
    return NextResponse.json({ received: true });
  }

  if (eventType === 'user.deleted') {
    const deleted = event.data as DeletedObjectJSON;
    const id = String(deleted.id);
    await prisma.user.update({ where: { id }, data: { isActive: false, email: `deleted_${Date.now()}_${id}@deleted.local` } });
    console.log(`Soft deleted user in Prisma: ${id}`);
    return NextResponse.json({ received: true });
  }

  console.log(`Unhandled Clerk webhook event: ${eventType}`);
  return NextResponse.json({ received: true });
}
