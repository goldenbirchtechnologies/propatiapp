'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Banknote,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  Eye,
  Fingerprint,
  Globe2,
  LockKeyhole,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { useKycStatus } from '@/lib/dojah-client';
import { agentTypeLabel, type AgentType } from '@/lib/onboarding/agent-details';
import type { SettlementSummary } from '@/lib/settlement';
import { cn } from '@/lib/utils';
import { AgentProfileDialogs } from './_components/AgentProfileDialogs';
import type { AgentProfileData, AgentProfileEditor } from './_components/profile-types';

const tierLabels: Record<string, string> = {
  senior: 'Senior agent',
  standard: 'Certified agent',
  probation: 'Agent in review',
};

const boardLabels: Record<string, string> = {
  LASRERA: 'LASRERA',
  ESVARBON: 'ESVARBON',
  NIESV: 'NIESV',
  EAR: 'Estate Agents Registration',
};

type Tone = 'verified' | 'pending' | 'review' | 'attention' | 'neutral' | 'not_started';

const toneClasses: Record<Tone, string> = {
  verified:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
  pending:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200',
  review:
    'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-200',
  attention:
    'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-200',
  neutral:
    'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300',
  not_started:
    'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400',
};

const toneDots: Record<Tone, string> = {
  verified: 'bg-emerald-500',
  pending: 'bg-amber-500',
  review: 'bg-blue-500',
  attention: 'bg-rose-500',
  neutral: 'bg-zinc-400',
  not_started: 'bg-zinc-300 dark:bg-zinc-600',
};

function formatDate(value: string | Date | null | undefined) {
  if (!value) return 'Not available';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function initials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function maskPhone(value: string | null) {
  if (!value) return 'Not provided';
  const digits = value.replace(/\D/g, '');
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : '••••';
}

function titleCase(value?: string | null) {
  if (!value) return '';
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function stringList(value: unknown) {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is string => typeof item === 'string' && Boolean(item.trim()),
    );
  }
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

function unique(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function businessName(user: AgentProfileData) {
  const business = user.onboardingDetails.business;
  const databaseProfile = user.businessProfiles[0]?.companyName;
  if (business.agentType === 'affiliated') {
    return business.brokerageName || databaseProfile || '';
  }
  if (business.agentType === 'broker') {
    return business.registeredName || business.tradingName || databaseProfile || '';
  }
  return business.tradingName || business.registeredName || databaseProfile || '';
}

function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-4',
        toneClasses[tone],
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', toneDots[tone])} aria-hidden="true" />
      {children}
    </span>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof UserRound;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-6 text-zinc-950 dark:text-white">
            {title}
          </h2>
          <p className="mt-0.5 max-w-[65ch] text-xs leading-5 text-zinc-600 dark:text-zinc-400">
            {description}
          </p>
        </div>
      </div>
      {action}
    </div>
  );
}

function EditButton({
  onClick,
  label = 'Edit',
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
    >
      {label}
      <Pencil className="size-3.5" aria-hidden="true" />
    </button>
  );
}

function Detail({
  label,
  value,
  action,
  actionLabel = 'Add',
}: {
  label: string;
  value: React.ReactNode;
  action?: () => void;
  actionLabel?: string;
}) {
  const hasValue = Boolean(value);
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd
        className={cn(
          'mt-1.5 break-words text-sm leading-5',
          hasValue
            ? 'font-medium text-zinc-900 dark:text-zinc-100'
            : 'text-zinc-500 dark:text-zinc-400',
        )}
      >
        {value || 'Not added'}
      </dd>
      {!hasValue && action ? (
        <button
          type="button"
          onClick={action}
          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:text-emerald-300"
        >
          {actionLabel}
          <ChevronRight className="size-3" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function ListValues({
  values,
  empty,
  onAdd,
}: {
  values: string[];
  empty: string;
  onAdd: () => void;
}) {
  if (!values.length) {
    return (
      <div>
        <p className="text-sm leading-5 text-zinc-500 dark:text-zinc-400">{empty}</p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-1 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
        >
          Add details
        </button>
      </div>
    );
  }

  return (
    <ul className="space-y-1.5">
      {values.map((value) => (
        <li
          key={value}
          className="flex items-start gap-2 text-sm leading-5 text-zinc-900 dark:text-zinc-100"
        >
          <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
          <span>{value}</span>
        </li>
      ))}
    </ul>
  );
}

function RequirementRow({
  title,
  description,
  tone,
  label,
  action,
}: {
  title: string;
  description: string;
  tone: Tone;
  label: string;
  action: { href?: string; onClick?: () => void; label: string };
}) {
  const actionClass =
    'mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:text-emerald-300';

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-5 text-zinc-950 dark:text-white">{title}</p>
          <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">{description}</p>
        </div>
        <StatusBadge tone={tone}>{label}</StatusBadge>
      </div>
      {action.href ? (
        <Link href={action.href} className={actionClass}>
          {action.label}
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      ) : (
        <button type="button" onClick={action.onClick} className={actionClass}>
          {action.label}
          <ArrowRight className="size-3" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

export default function AgentProfileClient({
  user,
  settlement,
}: {
  user: AgentProfileData;
  settlement: SettlementSummary;
}) {
  const { data: kyc, loading: kycLoading, error: kycError, reload } = useKycStatus();
  const [editor, setEditor] = useState<AgentProfileEditor | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const onboarding = user.onboardingDetails;
  const license = user.licenses[0] ?? null;
  const business = onboarding.business;
  const operating = onboarding.operating;
  const services = onboarding.services;
  const areas = unique([
    ...stringList(user.agentAreas),
    ...operating.operationalTerritories,
    ...operating.additionalStates,
  ]);
  const professionalName =
    onboarding.profile.displayName.trim() || user.fullName.trim() || 'Agent';
  const professionalTitle =
    onboarding.profile.professionalTitle.trim() ||
    license?.licenseType ||
    tierLabels[user.agentTier] ||
    '';
  const biography =
    onboarding.profile.biography.trim() || user.agentBio?.trim() || user.profileBio?.trim() || '';
  const primaryLocation = [operating.city, operating.lga, operating.stateName]
    .filter(Boolean)
    .join(', ');
  const businessLabel = businessName(user);
  const businessVerification = user.businessProfiles.some((profile) => profile.verified);
  const registration =
    business.agentType === 'affiliated'
      ? business.brokerageRegistration
      : business.cacNumber || business.registrationStatus;
  const businessAddress =
    business.officeAddress || operating.officeAddress || business.branch || '';
  const businessContact =
    business.brokerageContact ||
    business.businessEmail ||
    business.businessPhone ||
    onboarding.profile.corporateEmail;
  const representative =
    business.agentType === 'affiliated'
      ? business.position
      : business.authorizedRepresentative;
  const yearsActive = Math.max(
    0,
    Math.floor(
      (Date.now() - new Date(user.createdAt).getTime()) /
        (365.25 * 24 * 60 * 60 * 1000),
    ),
  );
  const hasApplicationRecord = Boolean(
    onboarding.review.submittedAt || user.applicationReference,
  );
  const accountTone: Tone = user.agentApproved
    ? 'verified'
    : hasApplicationRecord
      ? 'pending'
      : 'neutral';
  const accountLabel = user.agentApproved
    ? 'Approved'
    : hasApplicationRecord
      ? 'Approval pending'
      : 'Not submitted';

  const profileContent = useMemo(
    () => [
      {
        label: 'Professional title',
        complete: Boolean(onboarding.profile.professionalTitle.trim()),
        editor: 'professional' as const,
      },
      {
        label: 'Professional biography',
        complete: Boolean(biography),
        editor: 'professional' as const,
      },
      {
        label: 'Agent relationship',
        complete: Boolean(business.agentType),
        editor: 'business' as const,
      },
      {
        label: 'Business name',
        complete: Boolean(businessLabel),
        editor: 'business' as const,
      },
      {
        label: 'Service areas',
        complete: Boolean(areas.length || primaryLocation),
        editor: 'coverage' as const,
      },
      {
        label: 'Services offered',
        complete: services.services.length > 0,
        editor: 'coverage' as const,
      },
      {
        label: 'Property specializations',
        complete: services.specializations.length > 0,
        editor: 'coverage' as const,
      },
      {
        label: 'Primary expertise',
        complete: Boolean(services.primaryExpertise.trim()),
        editor: 'coverage' as const,
      },
    ],
    [
      areas.length,
      biography,
      business.agentType,
      businessLabel,
      onboarding.profile.professionalTitle,
      primaryLocation,
      services.primaryExpertise,
      services.services.length,
      services.specializations.length,
    ],
  );
  const completedProfileFields = profileContent.filter((item) => item.complete).length;
  const completion = Math.round(
    (completedProfileFields / profileContent.length) * 100,
  );
  const profileSummaryMissing = profileContent.filter((item) => !item.complete).slice(0, 2);

  const providerStatus = kyc?.status ?? settlement.identity.status;
  const identityVerified = user.idVerified || providerStatus === 'approved';
  const identityTone: Tone =
    identityVerified
      ? 'verified'
      : providerStatus === 'rejected'
        ? 'attention'
        : providerStatus === 'in_progress' || providerStatus === 'requires_review'
          ? 'review'
          : 'not_started';
  const identityLabel = identityVerified
    ? 'Verified'
    : providerStatus === 'rejected'
      ? 'Action required'
      : providerStatus === 'in_progress'
        ? 'Processing'
        : providerStatus === 'requires_review'
          ? 'Under review'
        : 'Not started';

  const credentialSubmitted = Boolean(
    onboarding.verification.professionalBody ||
      onboarding.verification.board ||
      onboarding.verification.licenseNumber ||
      onboarding.verification.membershipNumber,
  );
  const credentialTone: Tone = license
    ? 'verified'
    : credentialSubmitted
      ? 'review'
      : 'not_started';
  const credentialLabel = license
    ? 'Verified'
    : credentialSubmitted
      ? 'Submitted'
      : 'Not started';
  const supportingDocuments =
    onboarding.verification.businessDocumentIds.length +
    onboarding.verification.professionalDocumentIds.length;
  const phoneTone: Tone = user.phoneVerified ? 'verified' : 'pending';
  const paymentTone: Tone =
    settlement.settlement.state === 'verified'
      ? 'verified'
      : settlement.settlement.state === 'pending'
        ? 'pending'
        : 'not_started';
  const paymentLabel =
    settlement.settlement.state === 'verified'
      ? 'Configured'
      : settlement.settlement.state === 'pending'
        ? 'Pending review'
        : 'Not started';
  const professionalReady = Boolean(
    onboarding.profile.professionalTitle.trim() &&
      biography &&
      (areas.length || primaryLocation),
  );
  const professionalStarted = Boolean(
    onboarding.profile.professionalTitle.trim() ||
      biography ||
      onboarding.profile.languages.length ||
      user.avatarUrl,
  );
  const businessReady = Boolean(business.agentType && businessLabel);
  const identityChecks = [
    { label: 'NIN', detail: 'National identity number', verified: user.ninVerified },
    {
      label: 'Phone number',
      detail: 'Registered mobile number',
      verified: user.phoneVerified,
    },
    {
      label: 'Government ID',
      detail: 'Photo identification and biometric match',
      verified: identityVerified,
    },
    { label: 'BVN', detail: 'Bank identity check', verified: user.bvnVerified },
  ];
  const verifiedChecks = identityChecks.filter((check) => check.verified).length;
  const identityProgress = Math.round((verifiedChecks / identityChecks.length) * 100);
  const activityEmpty =
    user.managedListings.length === 0 &&
    user.agentAgreements.length === 0 &&
    user.receivedTransactions.length === 0;
  const publicPreviewHref = `/find-agent?q=${encodeURIComponent(professionalName)}`;
  const mfaEnabled = Boolean(user.mfa?.totpVerified) || user.mfa?.status === 'active';

  const readiness = [
    {
      title: 'Professional profile',
      description: professionalReady
        ? 'Your title, biography and operating presence are saved.'
        : professionalStarted
          ? 'Add the remaining professional details clients use to evaluate you.'
          : 'Add your title, biography and operating presence.',
      tone: professionalReady ? ('verified' as const) : professionalStarted ? ('pending' as const) : ('not_started' as const),
      label: professionalReady ? 'Complete' : professionalStarted ? 'In progress' : 'Not started',
      action: {
        onClick: () => setEditor('professional'),
        label: professionalReady ? 'Review profile' : 'Complete profile',
      },
    },
    {
      title: 'Business information',
      description: businessReady
        ? `${agentTypeLabel(business.agentType as AgentType)}${businessLabel ? ` · ${businessLabel}` : ''}`
        : business.agentType
          ? 'Add the business name and affiliation details for your working relationship.'
          : 'Choose how you work and add the relevant business details.',
      tone: businessReady ? ('verified' as const) : business.agentType ? ('pending' as const) : ('not_started' as const),
      label: businessReady ? 'Complete' : business.agentType ? 'In progress' : 'Not started',
      action: {
        onClick: () => setEditor('business'),
        label: businessReady ? 'Review business' : 'Add business details',
      },
    },
    {
      title: 'Phone verification',
      description: user.phoneVerified
        ? `${maskPhone(user.phone)} is verified.`
        : user.phone
          ? `Confirm the number ending in ${maskPhone(user.phone).slice(-4)} with a one-time code.`
          : 'Add and verify a phone number for account recovery and client contact.',
      tone: phoneTone,
      label: user.phoneVerified ? 'Verified' : 'Action required',
      action: {
        href: '/dashboard/agent?onboarding=1',
        label: user.phoneVerified ? 'Review contact details' : 'Verify phone number',
      },
    },
    {
      title: 'Identity verification',
      description: identityVerified
        ? 'The identity provider has confirmed your account identity.'
        : providerStatus === 'rejected'
          ? kyc?.rejectionReason || 'Review the provider feedback and submit the required correction.'
          : providerStatus === 'in_progress' || providerStatus === 'requires_review'
            ? 'Your identity submission is being processed.'
            : 'Complete the Dojah identity checks. No identity number is shown here.',
      tone: identityTone,
      label: identityLabel,
      action: {
        href: '/dashboard/verification/dojah-kyc',
        label: identityVerified
          ? 'View verification'
          : providerStatus === 'rejected'
            ? 'Resolve verification'
            : 'Continue verification',
      },
    },
    {
      title: 'Professional credentials',
      description: license
        ? `${boardLabels[license.board] ?? license.board} credential approved${license.validUntil ? ` · valid until ${formatDate(license.validUntil)}` : ''}.`
        : credentialSubmitted
          ? 'Your credential has been recorded and is awaiting a verification decision.'
          : 'Submit a current real-estate credential for review.',
      tone: credentialTone,
      label: credentialLabel,
      action: {
        href: '/dashboard/agent/verifications/license',
        label: license ? 'View credential' : credentialSubmitted ? 'Review submission' : 'Add credential',
      },
    },
    {
      title: 'Supporting documents',
      description: supportingDocuments
        ? `${supportingDocuments} supporting document${supportingDocuments === 1 ? '' : 's'} recorded in your onboarding draft.`
        : 'Upload the business or professional evidence requested for your application.',
      tone: supportingDocuments ? ('review' as const) : ('not_started' as const),
      label: supportingDocuments ? 'Submitted' : 'Not started',
      action: {
        href: '/dashboard/agent?onboarding=1',
        label: supportingDocuments ? 'Review documents' : 'Upload documents',
      },
    },
    {
      title: 'Payment and settlement',
      description:
        settlement.settlement.state === 'verified'
          ? `${settlement.settlement.bankName ?? 'Settlement account'} is verified for eligible payouts.`
          : settlement.settlement.state === 'pending'
            ? 'Your bank account is saved while the name and identity checks finish.'
            : 'Add the settlement account that eligible commissions should use.',
      tone: paymentTone,
      label: paymentLabel,
      action: {
        onClick: () => setEditor('settlement'),
        label: settlement.settlement.linked ? 'Review settlement' : 'Configure settlement',
      },
    },
  ];
  const completeRequirements = readiness.filter((item) => item.tone === 'verified').length;

  return (
    <main className="min-h-full bg-[#f6f8f7] px-4 py-6 text-zinc-950 dark:bg-black sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1280px]">
        <header className="mb-5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400"
          >
            <Link href="/dashboard/agent" className="hover:text-zinc-950 dark:hover:text-white">
              Dashboard
            </Link>
            <ChevronRight className="size-3" aria-hidden="true" />
            <span aria-current="page">Profile</span>
          </nav>
          <div className="mt-2 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
                Agent profile
              </h1>
              <p className="mt-1 max-w-[70ch] text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Manage the professional details clients see and track the requirements that are
                reviewed separately from profile completion.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={publicPreviewHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Eye className="size-4" aria-hidden="true" />
                Preview public profile
              </Link>
              <button
                type="button"
                onClick={() => setEditor('professional')}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[var(--sovereign)] px-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sovereign-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-black"
              >
                <Pencil className="size-4" aria-hidden="true" />
                Edit profile
              </button>
            </div>
          </div>
        </header>

        {notice ? (
          <div
            role="status"
            className="mb-5 flex items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200"
          >
            <span className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold underline underline-offset-4"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <section
          aria-labelledby="profile-summary-heading"
          className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-6">
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-emerald-50 text-xl font-semibold text-emerald-800 ring-1 ring-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" className="size-full object-cover" />
                ) : (
                  initials(professionalName)
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="profile-summary-heading"
                    className="text-xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white"
                  >
                    {professionalName}
                  </h2>
                  <StatusBadge tone={accountTone}>{accountLabel}</StatusBadge>
                </div>
                <p className="mt-1 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  {professionalTitle || 'Professional title not added'}
                </p>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  {agentTypeLabel(business.agentType as AgentType)}
                  {businessLabel ? ` · ${businessLabel}` : ''}
                </p>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    Member since {formatDate(user.createdAt)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Globe2 className="size-3.5" aria-hidden="true" />
                    {user.agentApproved
                      ? 'Marketplace publishing enabled'
                      : 'Publishing restricted'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="size-3.5" aria-hidden="true" />
                    {maskPhone(user.phone)}
                  </span>
                  {professionalName !== user.fullName ? (
                    <span>Legal profile: {user.fullName}</span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-200 bg-zinc-50/70 p-5 dark:border-zinc-800 dark:bg-zinc-900/50 lg:border-l lg:border-t-0">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Profile completion
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                    Profile content only. Verification and settlement are separate.
                  </p>
                </div>
                <span className="text-xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {completion}%
                </span>
              </div>
              <div
                className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completion}
                aria-label={`${completion}% of profile content complete`}
              >
                <div
                  className="h-full rounded-full bg-emerald-700 transition-[width] duration-200 motion-reduce:transition-none dark:bg-emerald-400"
                  style={{ width: `${completion}%` }}
                />
              </div>
              {profileSummaryMissing.length ? (
                <div className="mt-4">
                  <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Next useful additions
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {profileSummaryMissing.map((item) => (
                      <li key={item.label}>
                        <button
                          type="button"
                          onClick={() => setEditor(item.editor)}
                          className="flex w-full items-center justify-between gap-3 rounded-md py-1 text-left text-xs text-zinc-600 hover:text-emerald-800 dark:text-zinc-400 dark:hover:text-emerald-300"
                        >
                          <span>{item.label}</span>
                          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <Check className="size-4" aria-hidden="true" />
                  Core profile content is complete.
                </p>
              )}
              <details className="group mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <summary className="cursor-pointer list-none text-xs font-semibold text-zinc-700 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:text-zinc-300 dark:hover:text-white">
                  How completion is calculated
                  <ChevronRight
                    className="ml-1 inline size-3 transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  />
                </summary>
                <ul className="mt-3 space-y-1.5">
                  {profileContent.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400"
                    >
                      <span>{item.label}</span>
                      <span
                        className={
                          item.complete
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : ''
                        }
                      >
                        {item.complete ? 'Complete' : 'Missing'}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </div>
        </section>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="order-2 space-y-5 lg:order-1">
            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <SectionHeading
                icon={UserRound}
                title="Professional information"
                description="The experience, credentials and market context clients see when evaluating your profile."
                action={
                  <EditButton
                    onClick={() => setEditor('professional')}
                    label={professionalTitle ? 'Edit' : 'Complete'}
                  />
                }
              />
              <div className="mt-6 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <p className="max-w-[75ch] text-sm leading-6 text-zinc-700 dark:text-zinc-300">
                  {biography ||
                    'No biography added yet. Explain the clients you support, your market knowledge and how you work.'}
                </p>
                {!biography ? (
                  <button
                    type="button"
                    onClick={() => setEditor('professional')}
                    className="mt-2 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                  >
                    Add a biography
                  </button>
                ) : null}
              </div>
              <dl className="mt-6 grid gap-x-6 gap-y-5 border-t border-zinc-200 pt-5 sm:grid-cols-2 dark:border-zinc-800">
                <Detail
                  label="Professional title"
                  value={onboarding.profile.professionalTitle || license?.licenseType}
                  action={() => setEditor('professional')}
                  actionLabel="Add title"
                />
                <Detail
                  label="Years of experience"
                  value={
                    onboarding.profile.yearsExperience != null
                      ? `${onboarding.profile.yearsExperience} year${onboarding.profile.yearsExperience === 1 ? '' : 's'}`
                      : ''
                  }
                  action={() => setEditor('professional')}
                  actionLabel="Add experience"
                />
                <Detail
                  label="Certifications"
                  value={
                    license
                      ? `${boardLabels[license.board] ?? license.board} · ${license.registrationNo}`
                      : onboarding.verification.professionalBody
                        ? `${onboarding.verification.professionalBody}${onboarding.verification.membershipNumber ? ` · ${onboarding.verification.membershipNumber}` : ' · submitted'}`
                        : ''
                  }
                  action={() => {
                    window.location.href = '/dashboard/agent/verifications/license';
                  }}
                  actionLabel="Manage credential"
                />
                <Detail
                  label="Languages"
                  value={onboarding.profile.languages.join(', ')}
                  action={() => setEditor('professional')}
                  actionLabel="Add languages"
                />
                <Detail
                  label="Areas of expertise"
                  value={[
                    services.primaryExpertise,
                    ...operating.focusAreas,
                    ...stringList(user.agentAreas),
                  ]
                    .filter(Boolean)
                    .slice(0, 4)
                    .join(' · ')}
                  action={() => setEditor('coverage')}
                  actionLabel="Update expertise"
                />
                <Detail
                  label="Local market knowledge"
                  value={
                    primaryLocation
                      ? `${primaryLocation}${services.marketSegment ? ` · ${titleCase(services.marketSegment)} market` : ''}`
                      : ''
                  }
                  action={() => setEditor('coverage')}
                  actionLabel="Add market context"
                />
              </dl>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <SectionHeading
                icon={Building2}
                title="Business and affiliation"
                description="How you work and the business record associated with your agent profile."
                action={<EditButton onClick={() => setEditor('business')} />}
              />
              <div className="mt-5 flex flex-wrap items-center gap-2 border-y border-zinc-200 py-3 dark:border-zinc-800">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Business verification
                </span>
                <StatusBadge
                  tone={
                    businessVerification
                      ? 'verified'
                      : business.agentType
                        ? 'pending'
                        : 'not_started'
                  }
                >
                  {businessVerification
                    ? 'Verified'
                    : business.agentType
                      ? 'Not verified'
                      : 'Not started'}
                </StatusBadge>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Reviewed separately from the information below.
                </span>
              </div>
              <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                <Detail
                  label="Business or brokerage"
                  value={businessLabel}
                  action={() => setEditor('business')}
                  actionLabel="Add business"
                />
                <Detail
                  label="Registration"
                  value={titleCase(registration)}
                  action={() => setEditor('business')}
                  actionLabel="Add registration"
                />
                <Detail
                  label="Business address"
                  value={businessAddress}
                  action={() => setEditor('business')}
                  actionLabel="Add address"
                />
                <Detail
                  label="Business contact"
                  value={businessContact}
                  action={() => setEditor('business')}
                  actionLabel="Add contact"
                />
                <Detail
                  label="Authorized representative"
                  value={representative}
                  action={() => setEditor('business')}
                  actionLabel="Add representative"
                />
                <Detail
                  label="Business structure"
                  value={titleCase(business.businessStructure)}
                  action={() => setEditor('business')}
                  actionLabel="Add structure"
                />
                <Detail
                  label="Relationship"
                  value={agentTypeLabel(business.agentType as AgentType)}
                  action={() => setEditor('business')}
                  actionLabel="Set relationship"
                />
              </dl>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <SectionHeading
                icon={Globe2}
                title="Coverage, services and expertise"
                description="Your primary location, the areas you serve and the property work clients can request."
                action={<EditButton onClick={() => setEditor('coverage')} />}
              />
              <div className="mt-6 grid gap-x-8 gap-y-6 border-t border-zinc-200 pt-5 dark:border-zinc-800 sm:grid-cols-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                    <MapPin
                      className="size-4 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                    Service areas
                  </h3>
                  <div className="mt-3 rounded-lg bg-zinc-50 px-3.5 py-3 dark:bg-zinc-900">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Primary operating location
                    </p>
                    <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {primaryLocation || 'Not added'}
                    </p>
                  </div>
                  <div className="mt-4">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Additional territories
                    </p>
                    <div className="mt-2">
                      <ListValues
                        values={areas.filter((area) => area !== primaryLocation)}
                        empty="No additional service areas added."
                        onAdd={() => setEditor('coverage')}
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                    <BriefcaseBusiness
                      className="size-4 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                    Services offered
                  </h3>
                  <div className="mt-3">
                    <ListValues
                      values={services.services}
                      empty="No client-facing services selected."
                      onAdd={() => setEditor('coverage')}
                    />
                  </div>
                </div>
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                    <Building2
                      className="size-4 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                    Property specializations
                  </h3>
                  <div className="mt-3">
                    <ListValues
                      values={services.specializations}
                      empty="No property specializations selected."
                      onAdd={() => setEditor('coverage')}
                    />
                  </div>
                </div>
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                    <UsersRound
                      className="size-4 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                    Client and market preferences
                  </h3>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Detail
                      label="Primary expertise"
                      value={services.primaryExpertise}
                      action={() => setEditor('coverage')}
                    />
                    <Detail
                      label="Market segment"
                      value={titleCase(services.marketSegment)}
                      action={() => setEditor('coverage')}
                    />
                    <Detail
                      label="Preferred clients"
                      value={titleCase(services.clientCategory)}
                      action={() => setEditor('coverage')}
                    />
                    <Detail
                      label="Experience range"
                      value={
                        services.experienceRange
                          ? `${services.experienceRange} years`
                          : ''
                      }
                      action={() => setEditor('coverage')}
                    />
                  </dl>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <SectionHeading
                icon={ShieldCheck}
                title="Performance and activity"
                description="Counts from your actual marketplace records. No projected earnings or unsupported scores are shown."
              />
              <div className="mt-5 grid overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 sm:grid-cols-2 lg:grid-cols-4">
                <Metric
                  label="Active listings"
                  value={user.managedListings.length}
                  detail={
                    user.managedListings.length ? 'View your listings' : 'No active listings'
                  }
                  href="/dashboard/agent/listings"
                />
                <Metric
                  label="Completed mandates"
                  value={user.agentAgreements.length}
                  detail={
                    user.agentAgreements.length
                      ? 'Open signed mandates'
                      : 'No completed mandates'
                  }
                  href="/dashboard/agent/deals"
                />
                <Metric
                  label="Settled transactions"
                  value={user.receivedTransactions.length}
                  detail={
                    user.receivedTransactions.length
                      ? 'Review settlement records'
                      : 'No settled transactions'
                  }
                  href="/dashboard/agent/commissions"
                />
                <Metric
                  label="Years active"
                  value={yearsActive}
                  detail={
                    yearsActive
                      ? `Since ${new Date(user.createdAt).getFullYear()}`
                      : 'New account'
                  }
                />
              </div>
              {activityEmpty ? (
                <div className="mt-4 flex items-start gap-3 rounded-lg bg-zinc-50 px-4 py-3 dark:bg-zinc-900">
                  <CalendarDays
                    className="mt-0.5 size-4 shrink-0 text-zinc-500"
                    aria-hidden="true"
                  />
                  <p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    New agents start with zero activity. These counts will fill as you publish
                    listings, complete mandates and settle transactions.
                  </p>
                </div>
              ) : null}
            </section>
          </div>

          <aside className="order-1 space-y-5 lg:order-2" aria-label="Account readiness">
            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-white">
                    Account readiness
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    Completed requirements stay separate from account approval.
                  </p>
                </div>
                <StatusBadge tone={accountTone}>{accountLabel}</StatusBadge>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3 border-y border-zinc-200 py-3 dark:border-zinc-800">
                <div>
                  <p className="text-lg font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {completeRequirements} of {readiness.length}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    requirements complete
                  </p>
                </div>
                <Link
                  href="/dashboard/agent?onboarding=1"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                >
                  Continue onboarding
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-800">
                {readiness.map((item) => (
                  <RequirementRow
                    key={item.title}
                    title={item.title}
                    description={item.description}
                    tone={item.tone}
                    label={item.label}
                    action={item.action}
                  />
                ))}
              </ul>
              <div className="mt-3 border-t border-zinc-200 pt-3 text-xs leading-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                {user.applicationReference ? (
                  <p>
                    Application reference{' '}
                    <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                      {user.applicationReference}
                    </span>
                  </p>
                ) : (
                  <p>The application reference appears after submission.</p>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Fingerprint className="size-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-white">
                      Identity verification
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                      Powered by Dojah. Sensitive numbers are never shown here.
                    </p>
                  </div>
                </div>
                <StatusBadge tone={identityTone}>
                  {kycLoading ? 'Checking' : identityLabel}
                </StatusBadge>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    {verifiedChecks} of {identityChecks.length} checks verified
                  </span>
                  <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                    {identityProgress}%
                  </span>
                </div>
                <div
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={identityProgress}
                  aria-label={`${identityProgress}% of identity checks verified`}
                >
                  <div
                    className="h-full rounded-full bg-emerald-700 dark:bg-emerald-400"
                    style={{ width: `${identityProgress}%` }}
                  />
                </div>
              </div>
              <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
                {identityChecks.map((check) => (
                  <li
                    key={check.label}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {check.label}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {check.detail}
                      </p>
                    </div>
                    <StatusBadge tone={check.verified ? 'verified' : 'not_started'}>
                      {check.verified ? 'Verified' : 'Outstanding'}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
              {kyc?.rejectionReason || kycError ? (
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{kyc?.rejectionReason || kycError}</span>
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {kyc?.verifiedAt
                    ? `Last verified ${formatDate(kyc.verifiedAt)}`
                    : 'Provider status refreshes on request.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => reload()}
                    disabled={kycLoading}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  >
                    <RefreshCw
                      className={cn(
                        'size-3.5',
                        kycLoading && 'animate-spin motion-reduce:animate-none',
                      )}
                      aria-hidden="true"
                    />
                    Refresh
                  </button>
                  <Link
                    href="/dashboard/verification/dojah-kyc"
                    className="inline-flex h-8 items-center rounded-lg bg-[var(--sovereign)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--sovereign-hover)]"
                  >
                    {identityVerified ? 'View details' : 'Continue'}
                  </Link>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Banknote className="size-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-white">
                      Payment and settlement
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                      Separate from account approval and profile completion.
                    </p>
                  </div>
                </div>
                <StatusBadge tone={paymentTone}>{paymentLabel}</StatusBadge>
              </div>
              <dl className="mt-4 space-y-3 border-y border-zinc-200 py-3 dark:border-zinc-800">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Settlement account
                  </dt>
                  <dd className="text-right text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {settlement.settlement.linked
                      ? `${settlement.settlement.bankName ?? 'Bank account'} · ${settlement.settlement.accountNumberMasked ?? '••••'}`
                      : 'Not connected'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Payout eligibility
                  </dt>
                  <dd className="text-right text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {settlement.settlement.state === 'verified'
                      ? 'Eligible for verified settlements'
                      : 'On hold until verification'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Commission arrangement
                  </dt>
                  <dd className="max-w-[190px] text-right text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {onboarding.payout.commissionArrangement ||
                      titleCase(onboarding.payout.payoutPreference) ||
                      'Not configured'}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => setEditor('settlement')}
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[var(--sovereign)] px-3 text-sm font-semibold text-white hover:bg-[var(--sovereign-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <Banknote className="size-4" aria-hidden="true" />
                {settlement.settlement.linked
                  ? 'Review settlement account'
                  : 'Configure settlement'}
              </button>
              <p className="mt-2 text-center text-[11px] leading-5 text-zinc-500 dark:text-zinc-400">
                Bank details are masked and verified on the server through Paystack.
              </p>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-white">
                    Security and login
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    Account security stays in the dedicated settings area.
                  </p>
                </div>
                <LockKeyhole className="size-4 text-zinc-400" aria-hidden="true" />
              </div>
              <dl className="mt-4 space-y-3 border-y border-zinc-200 py-3 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Login method
                  </dt>
                  <dd className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    Email sign-in
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Two-factor authentication
                  </dt>
                  <dd>
                    <StatusBadge tone={mfaEnabled ? 'verified' : 'not_started'}>
                      {mfaEnabled ? 'Enabled' : 'Not enabled'}
                    </StatusBadge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Last login
                  </dt>
                  <dd className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    {user.lastLogin ? formatDate(user.lastLogin) : 'Not recorded'}
                  </dd>
                </div>
              </dl>
              <Link
                href="/dashboard/agent/settings/mfa"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
              >
                Manage security settings
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </section>
          </aside>
        </div>
      </div>

      <AgentProfileDialogs
        editor={editor}
        onEditorChange={setEditor}
        user={user}
        onSaved={setNotice}
      />
    </main>
  );
}

function Metric({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: number;
  detail: string;
  href?: string;
}) {
  const content = (
    <>
      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-[-0.02em] text-zinc-950 dark:text-white">
        {value}
      </p>
      <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
        {detail}
        {href ? <ChevronRight className="size-3" aria-hidden="true" /> : null}
      </p>
    </>
  );

  return href ? (
    <Link
      href={href}
      className="border-b border-zinc-200 p-4 transition-colors last:border-b-0 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-700 dark:border-zinc-800 dark:hover:bg-zinc-900 sm:[&:nth-child(odd)]:border-r lg:border-b-0 lg:border-r lg:last:border-r-0"
    >
      {content}
    </Link>
  ) : (
    <div className="border-b border-zinc-200 p-4 last:border-b-0 dark:border-zinc-800 sm:[&:nth-child(odd)]:border-r lg:border-b-0 lg:border-r lg:last:border-r-0">
      {content}
    </div>
  );
}
