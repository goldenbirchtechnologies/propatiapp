'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Building2,
  Check,
  FileCheck2,
  Fingerprint,
  History,
  LockKeyhole,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { AgentPageHeader } from '../_lib/agent-ui';
import { account as ui, Completion } from '../_lib/account';
import { cn } from '@/lib/utils';

type StageStatus = 'approved' | 'under_review' | 'action_required' | 'not_started' | 'locked';
type LicenseSummary = {
  id: string;
  licenseType: string;
  status: string;
  submittedAt: string;
  referenceId: string | null;
  reviewerNotes?: string | null;
};
type IdentitySummary = {
  status: string;
  startedAt: string;
  completedAt: string | null;
  failureReason: string | null;
} | null;

const statusCopy: Record<StageStatus, { label: string; className: string }> = {
  approved: {
    label: 'Verified',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20',
  },
  under_review: {
    label: 'Under review',
    className:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20',
  },
  action_required: {
    label: 'Action required',
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20',
  },
  not_started: {
    label: 'Not started',
    className:
      'bg-zinc-50 text-zinc-600 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800',
  },
  locked: {
    label: 'Locked',
    className:
      'bg-zinc-50 text-zinc-500 border-zinc-200 dark:bg-zinc-900/60 dark:text-zinc-500 dark:border-zinc-800',
  },
};

function Badge({ status }: { status: StageStatus }) {
  const copy = statusCopy[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium',
        copy.className,
      )}
    >
      {copy.label}
    </span>
  );
}

function dateLabel(value?: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(value),
  );
}

export default function AgentVerificationsClient({
  licenses,
  identityAttempt,
}: {
  licenses: LicenseSummary[];
  identityAttempt: IdentitySummary;
}) {
  const copyText = useTranslations();

  const latestLicense = licenses[0];
  const identityStatus: StageStatus =
    identityAttempt?.status === 'verified' ||
    identityAttempt?.status === 'approved' ||
    identityAttempt?.status === 'completed'
      ? 'approved'
      : identityAttempt?.status === 'rejected' || identityAttempt?.status === 'failed'
        ? 'action_required'
        : identityAttempt
          ? 'under_review'
          : 'not_started';
  const licenseStatus: StageStatus =
    latestLicense?.status === 'approved'
      ? 'approved'
      : latestLicense?.status === 'rejected'
        ? 'action_required'
        : latestLicense
          ? 'under_review'
          : 'not_started';
  const stages = [
    {
      id: 'identity',
      title: 'Identity verification',
      description: identityAttempt?.failureReason || 'Confirm your identity and biometrics with Dojah.',
      status: identityStatus,
      icon: <Fingerprint />,
      href: '/dashboard/verification/dojah-kyc',
    },
    {
      id: 'license',
      title: 'Professional licensing',
      description: latestLicense
        ? `${latestLicense.licenseType} submitted ${dateLabel(latestLicense.submittedAt)}.`
        : 'Submit a current real estate credential for review.',
      status: licenseStatus,
      icon: <Award />,
      href: '/dashboard/agent/verifications/license',
    },
    {
      id: 'office',
      title: 'Office verification',
      description: 'Office document submissions are currently unavailable.',
      status: 'not_started' as const,
      icon: <Building2 />,
    },
    {
      id: 'inspection',
      title: 'Physical inspection',
      description: 'Opens after office verification.',
      status: 'locked' as const,
      icon: <MapPin />,
    },
    {
      id: 'clearance',
      title: 'Final clearance',
      description: 'Issued when all required checks are approved.',
      status: 'locked' as const,
      icon: <ShieldCheck />,
    },
  ];
  const completed = stages.filter((stage) => stage.status === 'approved').length;
  const progress = Math.round((completed / stages.length) * 100);
  const next =
    stages.find((stage) => stage.status === 'action_required') ??
    stages.find((stage) => stage.href && stage.status === 'not_started');
  const activity = [
    ...(identityAttempt
      ? [
          {
            title:
              identityStatus === 'approved'
                ? 'Identity verification completed'
                : 'Identity verification started',
            detail: identityAttempt.failureReason || 'Dojah identity check',
            date: identityAttempt.completedAt || identityAttempt.startedAt,
            icon: <Fingerprint className="h-4 w-4" />,
          },
        ]
      : []),
    ...licenses.slice(0, 3).map((license) => ({
      title: `${license.licenseType} submitted`,
      detail: license.referenceId || 'Reference pending',
      date: license.submittedAt,
      icon: <FileCheck2 className="h-4 w-4" />,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className={ui.page}>
      <AgentPageHeader
        title={copyText('navigation.verifications')}
        description="Check your verification status and see which documents to submit."
      />
      <div className={ui.columns}>
        <div>
          <section className={ui.panel}>
            <header>
              <div className="flex items-center gap-4">
                <Completion label={copyText('workflow.progress')} value={progress} />
                <div>
                  <h2>{copyText('workflow.progress')}</h2>
                  <p className={ui.muted}>
                    {completed} of {stages.length} stages complete
                  </p>
                </div>
              </div>
            </header>
            <ol>
              {stages.map((stage) => (
                <li key={stage.id} className={ui.step}>
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl [&>svg]:size-5',
                      stage.status === 'locked'
                        ? 'bg-[var(--canvas)] text-[var(--quiet)]'
                        : 'bg-[var(--tint)] text-[var(--action)]',
                    )}
                    aria-hidden
                  >
                    {stage.status === 'approved' ? (
                      <Check />
                    ) : stage.status === 'locked' ? (
                      <LockKeyhole />
                    ) : (
                      stage.icon
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">{stage.title}</h3>
                      <Badge status={stage.status} />
                    </div>
                    <p className="mt-1">{stage.description}</p>
                    {stage.href && (
                      <Link href={stage.href} className={ui.link}>
                        {stage.status === 'not_started'
                          ? 'Start verification'
                          : stage.status === 'action_required'
                            ? 'Resolve issue'
                            : stage.id === 'identity'
                              ? 'View verification'
                              : copyText('onboarding.viewSubmission')}{' '}
                        <ArrowRight />
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <aside className="space-y-5">
            <section className="rounded-2xl bg-[var(--tint)] p-5">
              <p className="flex items-center gap-2 text-xs font-semibold text-[var(--action)]">
                <ShieldCheck size={18} /> Next step
              </p>
              <h2 className="mt-3 font-semibold text-lg">{next?.title ?? 'No action needed'}</h2>
              <p className={cn(ui.muted, 'mt-1')}>
                {next?.status === 'action_required'
                  ? (next.id === 'identity'
                      ? identityAttempt?.failureReason
                      : latestLicense?.reviewerNotes) || 'Review the feedback and correct your details.'
                  : (next?.description ??
                    'You’ve submitted everything available. Check back here for updates.')}
              </p>
              {next?.href && (
                <Link href={next.href} className={cn(ui.primary, 'mt-4')}>
                  {next.status === 'action_required'
                    ? 'Resolve issue'
                    : next.id === 'identity'
                      ? copyText('operations.verifyIdentity')
                      : 'Submit license'}
                  <ArrowRight />
                </Link>
              )}
            </section>
            <section className={ui.panel}>
              <header>
                <h2>{copyText('workspace.recentActivity')}</h2>
                <History size={18} aria-hidden />
              </header>
              {activity.length === 0 ? (
                <p className={cn(ui.muted, 'p-5')}>
                  Your submissions and review updates will appear here.
                </p>
              ) : (
                <ol>
                  {activity.map((item, index) => (
                    <li key={index} className={ui.step}>
                      <span className="mt-1 text-[var(--action)]">{item.icon}</span>
                      <div>
                        <h3 className="font-medium">{item.title}</h3>
                        <p>{item.detail}</p>
                        <time className="mt-1 block text-xs text-[var(--quiet)]" dateTime={item.date}>
                          {dateLabel(item.date)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
