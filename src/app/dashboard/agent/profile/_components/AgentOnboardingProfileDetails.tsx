import Link from 'next/link';
import {
  ArrowUpRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock3,
  FileCheck2,
  Globe2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import {
  agentTypeLabel,
  type AgentOnboardingDetails,
  type AgentType,
} from '@/lib/onboarding/agent-details';
import { cn } from '@/lib/utils';

function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-zinc-200 bg-white p-6 shadow-[0_4px_8px_-2px_rgba(24,39,75,0.05)]',
        className,
      )}
    >
      {children}
    </section>
  );
}

function PanelHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Building2;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e9f7f1] text-[#137a55]">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-zinc-950">{title}</h2>
          <p className="mt-1 max-w-[62ch] text-xs leading-5 text-zinc-500">
            {description}
          </p>
        </div>
      </div>
      <EditLink />
    </div>
  );
}

function EditLink() {
  return (
    <Link
      href="/dashboard/agent?onboarding=1"
      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-[#137a55] hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus:ring-[#137a55]"
    >
      Edit
      <ArrowUpRight className="h-3.5 w-3.5" />
    </Link>
  );
}

function Detail({
  label,
  value,
  empty,
  className,
}: {
  label: string;
  value: React.ReactNode;
  empty?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[11px] font-semibold text-zinc-500">{label}</dt>
      <dd
        className={cn(
          'mt-1.5 break-words text-sm leading-5',
          empty ? 'text-zinc-400' : 'font-medium text-zinc-800',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function TagList({
  values,
  empty,
  limit = 12,
}: {
  values: string[];
  empty: string;
  limit?: number;
}) {
  if (values.length === 0) {
    return <span className="text-sm text-zinc-400">{empty}</span>;
  }

  const visible = values.slice(0, limit);
  return (
    <span className="flex flex-wrap gap-1.5">
      {visible.map((value) => (
        <span
          key={value}
          className="inline-flex rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700"
        >
          {value}
        </span>
      ))}
      {values.length > limit ? (
        <span className="inline-flex rounded-full bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-500">
          +{values.length - limit}
        </span>
      ) : null}
    </span>
  );
}

function arrangementLabel(value?: 'physical' | 'remote' | 'both') {
  if (value === 'physical') return 'Physical office';
  if (value === 'remote') return 'Remote';
  if (value === 'both') return 'Office and remote';
  return 'Not provided';
}

function businessName(details: AgentOnboardingDetails) {
  if (details.business.agentType === 'broker') {
    return details.business.registeredName || details.business.tradingName;
  }
  if (details.business.agentType === 'affiliated') {
    return details.business.brokerageName;
  }
  return details.business.tradingName;
}

function registrationLabel(details: AgentOnboardingDetails) {
  if (details.business.agentType === 'broker') {
    return details.business.cacNumber || details.business.registrationStatus || '';
  }
  return details.business.brokerageRegistration || details.business.registrationStatus || '';
}

function titleCase(value?: string) {
  if (!value) return 'Not provided';
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function AgentBusinessProfileCard({
  details,
}: {
  details: AgentOnboardingDetails;
}) {
  const business = details.business;
  const type = business.agentType as AgentType | undefined;
  const name = businessName(details);
  const registration = registrationLabel(details);
  const contact =
    business.brokerageContact || business.businessEmail || business.businessPhone;

  return (
    <Panel>
      <PanelHeading
        icon={Building2}
        title="Business and affiliation"
        description="How you operate, who you are attached to, and the business details recorded during onboarding."
      />

      {!type ? (
        <div className="mt-5 rounded-xl bg-zinc-50 p-4">
          <p className="text-sm font-semibold text-zinc-800">
            Professional role not selected
          </p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            Complete agent type and business setup to show the correct affiliation and company
            details here.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e9f7f1] px-2.5 py-1 text-[11px] font-semibold text-[#126747]">
              <BriefcaseBusiness className="h-3.5 w-3.5" />
              {agentTypeLabel(type)}
            </span>
            {business.invitationStatus ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
                <ShieldCheck className="h-3.5 w-3.5 text-[#137a55]" />
                Affiliation {titleCase(business.invitationStatus)}
              </span>
            ) : null}
          </div>

          <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Detail label="Business or brokerage" value={name || 'Not provided'} empty={!name} />
            <Detail
              label="Registration"
              value={titleCase(registration)}
              empty={!registration}
            />
            <Detail
              label={type === 'affiliated' ? 'Branch or office' : 'Business address'}
              value={
                type === 'affiliated'
                  ? business.branch || business.officeAddress || 'Not provided'
                  : business.officeAddress || details.operating.officeAddress || 'Not provided'
              }
              empty={
                !(type === 'affiliated'
                  ? business.branch || business.officeAddress
                  : business.officeAddress || details.operating.officeAddress)
              }
            />
            <Detail
              label={type === 'affiliated' ? 'Position' : 'Authorized representative'}
              value={
                type === 'affiliated'
                  ? business.position || 'Not provided'
                  : business.authorizedRepresentative || 'Not provided'
              }
              empty={
                !(type === 'affiliated'
                  ? business.position
                  : business.authorizedRepresentative)
              }
            />
            <Detail label="Business contact" value={contact || 'Not provided'} empty={!contact} />
            <Detail
              label="Business structure"
              value={titleCase(business.businessStructure)}
              empty={!business.businessStructure}
            />
          </dl>
        </>
      )}
    </Panel>
  );
}

export function AgentCoverageProfileCard({
  details,
}: {
  details: AgentOnboardingDetails;
}) {
  const operating = details.operating;
  const services = details.services;
  const location = [operating.city, operating.lga, operating.stateName]
    .filter(Boolean)
    .join(', ');

  return (
    <Panel>
      <PanelHeading
        icon={Globe2}
        title="Coverage, services and expertise"
        description="The areas you serve and the real estate work clients can ask your profile to handle."
      />

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div>
          <div className="flex items-start gap-3 rounded-xl bg-zinc-50 p-4">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#137a55]" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900">
                {location || 'Primary location not added'}
              </p>
              <p className="mt-1 text-xs leading-5 text-zinc-500">
                {arrangementLabel(operating.arrangement)}
                {operating.additionalStates.length > 0
                  ? ` · Also serving ${operating.additionalStates.join(', ')}`
                  : ''}
              </p>
            </div>
          </div>

          <dl className="mt-5 space-y-4">
            <Detail
              label="Service territories"
              value={
                <TagList
                  values={operating.operationalTerritories}
                  empty="No operating territory added"
                />
              }
            />
            <Detail
              label="Property focus"
              value={
                <TagList values={operating.focusAreas} empty="No property focus selected" />
              }
            />
          </dl>
        </div>

        <div className="border-t border-zinc-200 pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <dl className="space-y-4">
            <Detail
              label="Services provided"
              value={
                <TagList
                  values={services.services}
                  empty="No client-facing services selected"
                  limit={9}
                />
              }
            />
            <Detail
              label="Property specializations"
              value={
                <TagList
                  values={services.specializations}
                  empty="No specializations selected"
                />
              }
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Detail
                label="Primary expertise"
                value={services.primaryExpertise || 'Not provided'}
                empty={!services.primaryExpertise}
              />
              <Detail
                label="Market segment"
                value={titleCase(services.marketSegment)}
                empty={!services.marketSegment}
              />
              <Detail
                label="Preferred clients"
                value={titleCase(services.clientCategory)}
                empty={!services.clientCategory}
              />
              <Detail
                label="Experience range"
                value={services.experienceRange ? `${services.experienceRange} years` : 'Not provided'}
                empty={!services.experienceRange}
              />
            </div>
          </dl>
        </div>
      </div>
    </Panel>
  );
}

export function AgentApplicationRecordCard({
  details,
  applicationReference,
  identityVerified,
  phoneVerified,
  payoutStatus,
}: {
  details: AgentOnboardingDetails;
  applicationReference: string | null;
  identityVerified: boolean;
  phoneVerified: boolean;
  payoutStatus: string;
}) {
  const submittedAt = details.review.submittedAt;
  const professionalSubmitted = Boolean(
    details.verification.professionalBody ||
      details.verification.board ||
      details.verification.licenseNumber,
  );
  const businessDocuments =
    details.verification.businessDocumentIds.length +
    details.verification.professionalDocumentIds.length;

  return (
    <Panel>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 place-items-center rounded-xl bg-[#e9f7f1] text-[#137a55]">
            <FileCheck2 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-zinc-950">Application record</h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Submission and verification states remain separate.
            </p>
          </div>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
            submittedAt
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-700',
          )}
        >
          {submittedAt ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
          {submittedAt ? 'Submitted' : 'Draft'}
        </span>
      </div>

      <dl className="mt-5 space-y-4">
        <Detail
          label="Application reference"
          value={
            applicationReference ? (
              <span className="font-mono text-xs tracking-[0.03em] text-zinc-800">
                {applicationReference}
              </span>
            ) : (
              'Available after submission'
            )
          }
          empty={!applicationReference}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <RecordStatus
            label="Phone"
            value={phoneVerified ? 'Verified' : 'Verification required'}
            ok={phoneVerified}
          />
          <RecordStatus
            label="Identity"
            value={identityVerified ? 'Verified' : 'Verification pending'}
            ok={identityVerified}
          />
          <RecordStatus
            label="Professional credentials"
            value={professionalSubmitted ? 'Submitted' : 'Not submitted'}
            ok={professionalSubmitted}
          />
          <RecordStatus
            label="Supporting documents"
            value={
              businessDocuments > 0
                ? `${businessDocuments} uploaded`
                : 'No supporting documents'
            }
            ok={businessDocuments > 0}
          />
        </div>
        <RecordStatus
          label="Payout eligibility"
          value={payoutStatus}
          ok={payoutStatus === 'Active'}
        />
        <Detail
          label="Commission arrangement"
          value={
            details.payout.commissionArrangement ||
            (details.payout.payoutPreference
              ? titleCase(details.payout.payoutPreference)
              : 'Not configured')
          }
          empty={!details.payout.commissionArrangement && !details.payout.payoutPreference}
        />
      </dl>

      <div className="mt-5 flex items-start gap-2.5 border-t border-zinc-200 pt-4">
        <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#137a55]" />
        <p className="text-[11px] leading-5 text-zinc-500">
          Profile submission confirms receipt of your information. It does not mark identity,
          business, professional or regulatory checks as verified.
        </p>
      </div>
    </Panel>
  );
}

function RecordStatus({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 px-3.5 py-3">
      <p className="text-[10px] font-semibold text-zinc-500">{label}</p>
      <p
        className={cn(
          'mt-1.5 flex items-center gap-1.5 text-xs font-semibold',
          ok ? 'text-emerald-700' : 'text-amber-700',
        )}
      >
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <Clock3 className="h-3.5 w-3.5" />
        )}
        {value}
      </p>
    </div>
  );
}

