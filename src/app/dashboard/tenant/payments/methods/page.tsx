import { getTranslations, getLocale } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, CreditCard, Landmark, Plus, ShieldCheck } from 'lucide-react';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import {
  AccountPageHeader,
  AccountSection,
  StatusPill,
  UnavailableState,
} from '@/components/tenant-account/AccountUI';

function statusMeta(status: string) {
  if (status === 'active' || status === 'verified')
    return { label: 'Active', tone: 'verified' as const };
  if (status === 'failed' || status === 'revoked')
    return { label: status === 'revoked' ? 'Removed' : 'Action required', tone: 'rejected' as const };
  return { label: 'Processing', tone: 'processing' as const };
}

export default async function TenantPaymentMethodsPage() {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');
  const methods = await prisma.paymentMethod
    .findMany({ where: { userId: user.id, status: { not: 'revoked' } }, orderBy: { createdAt: 'desc' } })
    .catch(() => null);
  return (
    <TenantRailShell
      navigation={TENANT_NAVIGATION}
      userRole={user.role}
      userName={user.fullName}
      userAvatar={user.avatarUrl || undefined}
    >
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <AccountPageHeader
          title={copyText('navigation.paymentMethods')}
          description="Add a card or bank account for property payments."
          actions={
            <Link
              href="/dashboard/tenant/payments/methods/new"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              Add method
            </Link>
          }
        />
        <AccountSection
          title="Saved payment methods"
          description="Only masked details are displayed. PropatiBox does not store raw card numbers or CVV."
        >
          {!methods ? (
            <div role="alert" className="p-5 text-sm">
              We couldn’t load payment methods.{' '}
              <a
                className="font-semibold text-primary underline"
                href="/dashboard/tenant/payments/methods"
              >
                {copyText('common.tryAgain')}
              </a>
            </div>
          ) : methods.length ? (
            <div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
              {methods.map((method) => {
                const meta = statusMeta(method.status);
                const isBank = method.type === 'bank_account';
                return (
                  <div
                    key={method.id}
                    className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300">
                        {isBank ? <Landmark className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold capitalize text-zinc-900 dark:text-white">
                          {isBank
                            ? method.bankName || 'Bank account'
                            : `${method.cardBrand || 'Card'} ending in •••• ${method.cardLast4 || '—'}`}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {isBank
                            ? 'Nigerian bank account'
                            : `Expires ${method.cardExpMonth || '—'}/${method.cardExpYear || '—'}`}{' '}
                          · Added {new Date(method.createdAt).toLocaleDateString(regionTag)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <StatusPill status={meta.tone}>{meta.label}</StatusPill>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        <ShieldCheck className="h-4 w-4" />
                        Provider tokenised
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-5 py-10 text-center">
              <CreditCard className="mx-auto h-8 w-8 text-zinc-400" />
              <h2 className="mt-3 font-semibold text-zinc-900 dark:text-white">
                No payment methods saved
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-zinc-500">
                Add a bank account or card through the secure provider setup flow.
              </p>
              <Link
                href="/dashboard/tenant/payments/methods/new"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                Add your first method <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </AccountSection>
        <div className="grid gap-6 lg:grid-cols-2">
          <AccountSection
            title={copyText('account.paymentPreferences')}
            description="Choose an available method at checkout."
          >
            <div className="p-5">
              <UnavailableState
                title="No default payment method"
                description="Payment checkout will use the method selected by the supported provider flow. Automatic payments still require explicit authorisation."
              />
            </div>
          </AccountSection>
          <AccountSection
            title="Security and support"
            description="Payment methods are managed through Paystack-backed setup and account resolution."
          >
            <div className="p-5">
              <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Never share a PIN, CVV or full card number with PropatiBox support. If a method is
                expired or incorrect, add a replacement through the secure setup flow.
              </p>
              <Link
                href="/dashboard/tenant/support"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                {copyText('common.contactSupport')} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </AccountSection>
        </div>
      </div>
    </TenantRailShell>
  );
}
