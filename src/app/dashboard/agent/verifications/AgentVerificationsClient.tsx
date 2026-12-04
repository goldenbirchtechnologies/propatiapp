'use client';

import Link from 'next/link';
import { ArrowRight, Award, Building2, Check, Clock3, FileCheck2, Fingerprint, History, LockKeyhole, MapPin, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

type StageStatus = 'approved' | 'under_review' | 'action_required' | 'not_started' | 'locked';
type LicenseSummary = { id: string; licenseType: string; status: string; submittedAt: string; referenceId: string | null; reviewerNotes?: string | null };
type IdentitySummary = { status: string; startedAt: string; completedAt: string | null; failureReason: string | null } | null;

const statusCopy: Record<StageStatus, { label: string; className: string }> = {
  approved: { label: 'Verified', className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20' },
  under_review: { label: 'Under review', className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20' },
  action_required: { label: 'Action required', className: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20' },
  not_started: { label: 'Not started', className: 'bg-zinc-50 text-zinc-600 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800' },
  locked: { label: 'Locked', className: 'bg-zinc-50 text-zinc-500 border-zinc-200 dark:bg-zinc-900/60 dark:text-zinc-500 dark:border-zinc-800' },
};

function Badge({ status }: { status: StageStatus }) {
  const copy = statusCopy[status];
  return <span className={cn('inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium', copy.className)}>{copy.label}</span>;
}

function dateLabel(value?: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}

function StageIcon({ status, children }: { status: StageStatus; children: React.ReactNode }) {
  return <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full border', status === 'approved' ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300' : status === 'locked' ? 'border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-600' : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300')}>{children}</div>;
}

export default function AgentVerificationsClient({ licenses, identityAttempt }: { licenses: LicenseSummary[]; identityAttempt: IdentitySummary }) {
  const latestLicense = licenses[0];
  const identityStatus: StageStatus = identityAttempt?.status === 'verified' || identityAttempt?.status === 'approved' || identityAttempt?.status === 'completed' ? 'approved' : identityAttempt?.status === 'rejected' || identityAttempt?.status === 'failed' ? 'action_required' : identityAttempt ? 'under_review' : 'not_started';
  const licenseStatus: StageStatus = latestLicense?.status === 'approved' ? 'approved' : latestLicense?.status === 'rejected' ? 'action_required' : latestLicense ? 'under_review' : 'not_started';
  const stages = [
    { id: 'identity', title: 'Identity verification', description: 'Confirm your identity with the configured Dojah flow.', status: identityStatus, icon: <Fingerprint className="h-4 w-4" /> },
    { id: 'license', title: 'Professional licensing', description: latestLicense ? `${latestLicense.licenseType} submitted ${dateLabel(latestLicense.submittedAt)}.` : 'Submit a current real-estate credential for review.', status: licenseStatus, icon: <Award className="h-4 w-4" /> },
    { id: 'office', title: 'Office verification', description: 'Office details and supporting evidence are not connected to this workspace yet.', status: 'not_started' as const, icon: <Building2 className="h-4 w-4" /> },
    { id: 'inspection', title: 'Physical inspection', description: 'Available after an approved office verification record exists.', status: 'locked' as const, icon: <MapPin className="h-4 w-4" /> },
    { id: 'clearance', title: 'Final clearance', description: 'Issued after all required verification records are approved.', status: 'locked' as const, icon: <ShieldCheck className="h-4 w-4" /> },
  ];
  const completed = stages.filter((stage) => stage.status === 'approved').length;
  const progress = Math.round((completed / stages.length) * 100);
  const next = stages.find((stage) => stage.status === 'action_required' || stage.status === 'not_started');
  const nextHref = next?.id === 'identity' ? '/dashboard/verification/dojah-kyc' : next?.id === 'license' ? '/dashboard/agent/verifications/license' : null;
  const activity = [
    ...(identityAttempt ? [{ title: identityStatus === 'approved' ? 'Identity verification completed' : 'Identity verification started', detail: identityAttempt.failureReason || 'Dojah identity check', date: identityAttempt.completedAt || identityAttempt.startedAt, icon: <Fingerprint className="h-4 w-4" /> }] : []),
    ...licenses.slice(0, 3).map((license) => ({ title: `${license.licenseType} submitted`, detail: license.referenceId || 'Reference pending', date: license.submittedAt, icon: <FileCheck2 className="h-4 w-4" /> })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return <main className="mx-auto w-full max-w-6xl space-y-7 pb-10">
    <header className="flex flex-col gap-2 border-b border-zinc-200 pb-6 dark:border-zinc-800"><div className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400"><span>Agent workspace</span><span aria-hidden="true">/</span><span className="text-zinc-700 dark:text-zinc-300">Verifications</span></div><h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">Verifications</h1><p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">Manage your identity, professional credentials, and office verification requirements.</p></header>
    <section className="grid gap-5 lg:grid-cols-[1.4fr_0.9fr]" aria-label="Verification summary">
      <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Verification progress</p><p className="mt-1 text-2xl font-semibold text-zinc-950 dark:text-white">{completed} of {stages.length} stages completed</p></div><div className="text-right"><p className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">{progress}%</p><p className="text-xs text-zinc-500 dark:text-zinc-400">Required stages</p></div></div><Progress value={progress} className="mt-6 h-2" aria-label={`${progress}% verification progress`} /><div className="mt-3 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"><Clock3 className="h-4 w-4" />{completed === stages.length ? 'Verification complete' : 'Verification in progress'}</div></div>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 dark:border-emerald-500/20 dark:bg-emerald-500/10"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-800 dark:text-emerald-300">Next required action</p><h2 className="mt-3 text-lg font-semibold text-zinc-950 dark:text-white">{next ? next.title : 'You are up to date'}</h2><p className="mt-2 text-sm leading-6 text-zinc-700 dark:text-zinc-300">{next?.status === 'action_required' ? (next.id === 'identity' ? identityAttempt?.failureReason || 'Review the identity issue and try again.' : latestLicense?.reviewerNotes || 'Review the feedback and submit corrected details.') : next?.description || 'There are no pending verification actions.'}</p>{nextHref ? <Button asChild className="mt-5 w-full justify-between"><Link href={nextHref}>{next?.status === 'action_required' ? 'Resolve issue' : next?.id === 'identity' ? 'Start identity verification' : 'Continue license verification'}<ArrowRight className="h-4 w-4" /></Link></Button> : <p className="mt-5 text-xs font-medium text-emerald-800 dark:text-emerald-300">This step needs a connected workspace workflow.</p>}</div>
    </section>
    <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900" aria-labelledby="journey-heading"><div className="flex items-start justify-between gap-4"><div><h2 id="journey-heading" className="text-lg font-semibold text-zinc-950 dark:text-white">Your verification journey</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Each stage reflects a recorded backend status.</p></div><History className="h-5 w-5 text-zinc-400" /></div><div className="mt-6 grid gap-5 md:grid-cols-5">{stages.map((stage, index) => <div key={stage.id} className="relative flex gap-3 md:block">{index < stages.length - 1 && <div className="absolute left-[18px] top-10 h-[calc(100%+1.25rem)] w-px bg-zinc-200 dark:bg-zinc-800 md:left-1/2 md:top-9 md:h-px md:w-full" aria-hidden="true" />}<div className="relative z-10 flex shrink-0 justify-center md:justify-start"><StageIcon status={stage.status}>{stage.status === 'approved' ? <Check className="h-4 w-4" /> : stage.status === 'locked' ? <LockKeyhole className="h-4 w-4" /> : stage.icon}</StageIcon></div><div className="pb-1 md:mt-3"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-zinc-900 dark:text-white">{stage.title}</h3><Badge status={stage.status} /></div><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">{stage.description}</p></div></div>)}</div></section>
    <section className="grid gap-5 lg:grid-cols-[1.3fr_0.7fr]" aria-label="Verification requirements and activity"><div><div className="mb-4"><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Verification requirements</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Open a requirement to view its submission and review details.</p></div><div className="grid gap-4 md:grid-cols-3">{[
      { id: 'identity', title: 'Identity & biometrics', description: 'Complete the Dojah identity and biometric checks.', status: identityStatus, icon: <Fingerprint className="h-5 w-5" />, href: '/dashboard/verification/dojah-kyc', action: identityStatus === 'not_started' ? 'Start verification' : identityStatus === 'action_required' ? 'Resolve issue' : 'View verification' },
      { id: 'license', title: 'Professional licensing', description: latestLicense ? `${latestLicense.licenseType} is on file.` : 'Submit a professional real-estate credential.', status: licenseStatus, icon: <Award className="h-5 w-5" />, href: '/dashboard/agent/verifications/license', action: licenseStatus === 'not_started' ? 'Start verification' : licenseStatus === 'action_required' ? 'Resubmit documents' : 'View submission' },
      { id: 'office', title: 'Office verification', description: 'The agent office verification workflow is not connected yet.', status: 'not_started' as const, icon: <Building2 className="h-5 w-5" />, href: null, action: null },
    ].map((card) => <article key={card.id} className="flex min-h-[235px] flex-col rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-start justify-between gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">{card.icon}</div><Badge status={card.status} /></div><h3 className="mt-5 text-base font-semibold text-zinc-950 dark:text-white">{card.title}</h3><p className="mt-2 flex-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{card.description}</p>{card.href ? <Button asChild variant="outline" className="mt-5 w-full justify-between"><Link href={card.href}>{card.action}<ArrowRight className="h-4 w-4" /></Link></Button> : <p className="mt-5 text-xs text-zinc-500 dark:text-zinc-400">No action is available until this workflow is implemented.</p>}</article>)}</div></div>
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Recent activity</h2><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Recorded submission and review updates.</p></div><History className="h-5 w-5 text-zinc-400" /></div>{activity.length === 0 ? <div className="mt-8 rounded-lg bg-zinc-50 p-5 text-sm text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">No verification activity yet. Your submission and review updates will appear here.</div> : <div className="mt-6 space-y-5">{activity.map((item, index) => <div key={`${item.date}-${index}`} className="flex gap-3"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{item.icon}</div><div className="min-w-0"><p className="text-sm font-medium text-zinc-900 dark:text-white">{item.title}</p><p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">{item.detail}</p><time className="mt-1 block text-xs text-zinc-400 dark:text-zinc-500" dateTime={item.date}>{dateLabel(item.date)}</time></div></div>)}</div>}</div>
    </section>
    <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /><p>Office verification, inspection, and final clearance are shown only when their corresponding agent records exist. This page does not infer approval from a profile or uploaded document.</p></div>
  </main>;
}
