import { getTranslations, getLocale } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Clock3, FileCheck2, Mail, Phone, ShieldCheck } from 'lucide-react';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import { AccountPageHeader, AccountSection, MetricTile, ProgressBar, StatusPill, type AccountStatus } from '@/components/tenant-account/AccountUI';

function kycStatus(value: string | null | undefined): { label: string; tone: AccountStatus } {
  if (value === 'approved') return { label: 'Verified', tone: 'verified' };
  if (value === 'in_progress') return { label: 'Processing', tone: 'processing' };
  if (value === 'requires_review') return { label: 'Under review', tone: 'review' };
  if (value === 'rejected') return { label: 'Action required', tone: 'rejected' };
  return { label: 'Not started', tone: 'not_started' };
}

export default async function TenantVerificationPage() {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');

  const [kyc, attempts, documentCount, taxCredential] = await Promise.all([
    prisma.userKyc.findUnique({ where: { userId: user.id }, select: { status: true, verifiedAt: true, rejectedAt: true, rejectionReason: true, updatedAt: true } }).catch(() => null),
    prisma.verificationAttempt.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, provider: true, status: true, startedAt: true, completedAt: true, failureReason: true } }).catch(() => []),
    prisma.document.count({ where: { uploadedById: user.id, type: 'verification' } }).catch(() => 0),
    prisma.verifiedCredential.findFirst({ where: { userId: user.id, type: 'tin', status: 'approved' }, select: { verifiedAt: true } }).catch(() => null),
  ]);

  const identity = kycStatus(kyc?.status);
  const states = [
    { key: 'email', label: 'Email verification', description: user.email, status: user.emailVerified ? ('verified' as AccountStatus) : ('attention' as AccountStatus), statusLabel: user.emailVerified ? 'Verified' : 'Action required', icon: Mail, href: null },
    { key: 'phone', label: 'Phone verification', description: user.phone || 'Add a phone number in your profile before requesting an OTP.', status: user.phoneVerified ? ('verified' as AccountStatus) : user.phone ? ('attention' as AccountStatus) : ('not_started' as AccountStatus), statusLabel: user.phoneVerified ? 'Verified' : user.phone ? 'Action required' : 'Not started', icon: Phone, href: '/dashboard/tenant/profile?edit=1' },
    { key: 'identity', label: 'Identity verification', description: kyc?.rejectionReason || 'Dojah checks are the source of truth for identity status.', status: identity.tone, statusLabel: identity.label, icon: ShieldCheck, href: '/dashboard/verification/dojah-kyc' },
    { key: 'tax', label: 'Tax identity', description: 'Verify TIN through Dojah for official stamp-duty assessment.', status: taxCredential ? ('verified' as AccountStatus) : ('not_started' as AccountStatus), statusLabel: taxCredential ? 'Verified' : 'Not started', icon: ShieldCheck, href: '/dashboard/verification/business' },
    { key: 'documents', label: 'Supporting documents', description: documentCount ? `${documentCount} verification document${documentCount === 1 ? '' : 's'} uploaded. Uploading does not approve a document.` : 'No verification documents uploaded yet.', status: documentCount ? ('review' as AccountStatus) : ('not_started' as AccountStatus), statusLabel: documentCount ? 'Under review' : 'Not started', icon: FileCheck2, href: '/dashboard/tenant/documents' },
  ];
  const verified = states.filter((item) => item.status === 'verified').length;

  return <TenantRailShell navigation={TENANT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><div className="mx-auto w-full max-w-6xl space-y-6"><AccountPageHeader title={copyText('navigation.verificationCentre')} description="Check your identity, contact details, tax status and supporting documents." /><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><MetricTile label="Verified requirements" value={`${verified}/${states.length}`} tone="green" /><MetricTile label="Pending or processing" value={states.filter((item) => ['processing', 'review'].includes(item.status)).length} tone="blue" /><MetricTile label={copyText('common.needsAttention')} value={states.filter((item) => item.status === 'attention' || item.status === 'rejected').length} tone="amber" /><MetricTile label="Last update" value={kyc?.updatedAt ? new Date(kyc.updatedAt).toLocaleDateString(regionTag, { day: '2-digit', month: 'short' }) : 'Not recorded'} /></div><AccountSection title="Verification overview" description="Only provider-confirmed results are marked verified."><div className="p-5"><ProgressBar value={(verified / states.length) * 100} label={`${verified} of ${states.length} requirements verified`} /></div></AccountSection><AccountSection title="Verification requirements" description="Open the relevant flow to complete a requirement or see what happens next."><div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">{states.map((item) => { const Icon = item.icon; return <div key={item.key} className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300"><Icon className="h-4 w-4" /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-zinc-900 dark:text-white">{item.label}</h2><StatusPill status={item.status}>{item.statusLabel}</StatusPill></div><p className="mt-1 text-sm text-zinc-500">{item.description}</p></div></div>{item.href ? <Link href={item.href} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/[0.05]">{item.status === 'verified' ? copyText('dashboard.viewDetails') : item.key === 'identity' ? 'Open identity flow' : copyText('common.open')}<ArrowRight className="h-4 w-4" /></Link> : <span className="text-xs text-zinc-400">Managed by account provider</span>}</div>; })}</div></AccountSection><AccountSection title="Verification history" description="Attempts are shown from the recorded provider audit trail.">{attempts.length ? <div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">{attempts.map((attempt) => { const status = attempt.status === 'approved' ? { label: 'Verified', tone: 'verified' as AccountStatus } : attempt.status === 'rejected' ? { label: 'Rejected', tone: 'rejected' as AccountStatus } : { label: attempt.status === 'in_progress' ? 'Processing' : 'Not completed', tone: attempt.status === 'in_progress' ? 'processing' as AccountStatus : 'neutral' as AccountStatus }; return <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="flex items-center gap-3"><Clock3 className="h-4 w-4 text-zinc-400" /><div><p className="text-sm font-medium text-zinc-900 dark:text-white">{attempt.provider} identity attempt</p><p className="mt-1 text-xs text-zinc-500">{copyText('workflow.started')} {new Date(attempt.startedAt).toLocaleString(regionTag)}</p>{attempt.failureReason && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{attempt.failureReason}</p>}</div></div><StatusPill status={status.tone}>{status.label}</StatusPill></div>; })}</div> : <div className="p-5 text-sm text-zinc-500">No identity attempts have been recorded yet.</div>}</AccountSection><p className="text-xs leading-5 text-zinc-500">Sensitive identity numbers are masked. Verification providers receive only the information required for the selected check.</p></div></TenantRailShell>;
}
