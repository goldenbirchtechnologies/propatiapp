import { getTranslations, getLocale } from 'next-intl/server';
import type { VerificationType } from '@prisma/client';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { PageHeader, StatusBadge } from '@/components/ui';

export const dynamic = 'force-dynamic';

const VERIFICATION_TYPES: { key: VerificationType; title: string; description: string; href: string; icon: string }[] = [
  {
    key: 'property',
    title: 'Property Verification',
    description: 'Verify ownership, documents, and physical inspection of a property.',
    href: '/dashboard/verification/guide?type=property',
    icon: '🏠',
  },
  {
    key: 'identity',
    title: 'Identity Verification',
    description: 'Verify your identity via the Dojah widget. Liveness is requested only when needed.',
    href: '/dashboard/verification/dojah-kyc',
    icon: '🪪',
  },
  {
    key: 'company',
    title: 'Company / Business Verification',
    description: 'Verify your business with the business registry, TIN, and company documents.',
    href: '/dashboard/verification/business',
    icon: '🏢',
  },
  {
    key: 'professional',
    title: 'Professional Verification',
    description: 'Verify professional credentials, licenses, and certifications.',
    href: '/dashboard/verification/guide?type=professional',
    icon: '📜',
  },
];

const ROLE_VERIFICATION_TYPES: Record<string, typeof VERIFICATION_TYPES> = {
  tenant: VERIFICATION_TYPES.filter(item => item.key === 'identity'),
  landlord: VERIFICATION_TYPES.filter(item => item.key === 'property' || item.key === 'identity' || item.key === 'company'),
  agent: VERIFICATION_TYPES.filter(item => item.key === 'professional' || item.key === 'identity' || item.key === 'company'),
  estate_manager: VERIFICATION_TYPES.filter(item => item.key === 'company' || item.key === 'property' || item.key === 'identity'),
  accountant: VERIFICATION_TYPES.filter(item => item.key === 'identity' || item.key === 'company'),
  admin: VERIFICATION_TYPES,
};

export default async function VerificationHubPage() {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');

  const visibleTypes = ROLE_VERIFICATION_TYPES[user.role.toLowerCase()] || VERIFICATION_TYPES;

  let verificationsError: string | null = null;
  let verifications: { id: string; type: string; overallStatus: string; updatedAt: Date }[] = [];

  try {
    verifications = await prisma.verification.findMany({
      where: { ownerId: user.id, type: { in: visibleTypes.map(item => item.key) } },
      select: { id: true, type: true, overallStatus: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
  } catch {
    verificationsError = 'Failed to load verifications';
  }

  if (verificationsError) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader title={copyText('navigation.verification')} />
        <div className="glass-card p-6 text-center">
          <p className="text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">{verificationsError}</p>
          <Link href="/dashboard/verification" className="mt-4 inline-block text-sm text-[#4edea3] underline">
            {copyText('common.retry')}
          </Link>
        </div>
      </div>
    );
  }

  const latestByType = new Map<string, (typeof verifications)[number]>();
  for (const v of verifications) {
    if (!latestByType.has(v.type)) latestByType.set(v.type, v);
  }

  return (
    <div className="p-6 space-y-6">
      <PageHeader title={copyText('navigation.verification')} description="Choose a verification type to begin or continue your application." />

      <div className="grid gap-4 md:grid-cols-2">
        {visibleTypes.map((item) => {
          const existing = latestByType.get(item.key);
          return (
            <Link
              key={item.key}
              href={item.href}
              className="glass-card p-5 hover:border-white/15 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-semibold text-zinc-900 dark:text-white">{item.title}</p>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{item.description}</p>
                </div>
                <span className="text-2xl">{item.icon}</span>
              </div>
              {existing && (
                <div className="mt-4 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                  <span>{copyText('workspace.statusCaption')} {existing.overallStatus.replace(/_/g, ' ')}</span>
                  <span>{new Date(existing.updatedAt).toLocaleDateString(regionTag)}</span>
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
