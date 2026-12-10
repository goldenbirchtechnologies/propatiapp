'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileText,
  LifeBuoy,
  MapPin,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Priority = 'critical' | 'high' | 'routine' | 'low';
type ServiceLevel = {
  id: string;
  propertyId: string;
  priority: Priority;
  qualifyingConditions: string | null;
  acknowledgementMinutes: number | null;
  assessmentMinutes: number | null;
  dispatchMinutes: number | null;
  arrivalMinutes: number | null;
  resolutionMinutes: number | null;
  escalationConditions: string | null;
  businessHours: string | null;
  exclusions: string | null;
  agreementReference: string | null;
};
type FacilityDocument = {
  id: string;
  propertyId: string;
  type: string;
  title: string;
  reference: string | null;
  revision: string | null;
  effectiveAt: string | null;
  updatedAt: string;
  responsibleOrganisation: string | null;
  issuingOrganisation?: string | null;
  certificateNumber?: string | null;
  scope?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  verificationSource?: string | null;
  downloadUrl?: string | null;
};
type FacilityProperty = {
  id: string;
  name: string;
  address: string;
  unitLabel?: string | null;
};
type FacilityContext = {
  properties: FacilityProperty[];
  serviceLevels: ServiceLevel[];
  documents: FacilityDocument[];
};

const sections = [
  { id: 'overview', label: 'Overview', icon: BookOpen },
  { id: 'service-levels', label: 'Service levels', icon: CalendarClock },
  { id: 'workflow', label: 'Maintenance workflow', icon: Wrench },
  { id: 'contractors', label: 'Contractor standards', icon: ShieldCheck },
  { id: 'warranties', label: 'Warranty & quality', icon: FileCheck2 },
  { id: 'responsibilities', label: 'Responsibilities', icon: ClipboardCheck },
  { id: 'documents', label: 'Documents & revisions', icon: FileText },
  { id: 'emergency', label: 'Emergency support', icon: LifeBuoy },
] as const;
type SectionId = (typeof sections)[number]['id'];

const priorities: Array<{ id: Priority; label: string; tone: string }> = [
  {
    id: 'critical',
    label: 'P1 · Critical',
    tone: 'text-red-700 dark:text-red-300',
  },
  {
    id: 'high',
    label: 'P2 · High',
    tone: 'text-amber-800 dark:text-amber-300',
  },
  {
    id: 'routine',
    label: 'P3 · Routine',
    tone: 'text-emerald-800 dark:text-emerald-300',
  },
  { id: 'low', label: 'P4 · Low', tone: 'text-zinc-700 dark:text-zinc-300' },
];

const stages = [
  [
    'Request intake and assessment',
    'Submit the issue, location, description and any safe-to-capture evidence. A ticket gives you a place to follow it.',
    'The property team can review the description, request more information and assess priority. Check the ticket history for updates actually recorded.',
  ],
  [
    'Technical review',
    'The property team reviews what is needed before deciding who should carry out the work.',
    'Review may consider prior repairs, an applicable warranty, parts, access needs and whether approval is needed. Decisions should be recorded on the ticket.',
  ],
  [
    'Assignment and repair',
    'When a service provider is assigned, check the ticket for the recorded assignment and appointment.',
    'Building access, technician check-in and repair progress count only when recorded. An acknowledgement does not mean dispatch or arrival.',
  ],
  [
    'Completion and verification',
    'Review the reported outcome and raise any remaining issue through the ticket before closure.',
    'Completion evidence, warranty, charges and sign-off apply only when supporting records exist. Keep the ticket reference for follow-up.',
  ],
] as const;

function dateLabel(value?: string | null) {
  if (!value) return 'Not supplied';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not supplied'
    : new Intl.DateTimeFormat('en-NG', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date);
}

function targetLabel(minutes: number | null) {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0)
    return 'Not specified';
  if (minutes === 0) return 'Immediate';
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 === 0
    ? `${minutes / 60} hr`
    : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

function documentStatus(document: FacilityDocument) {
  const now = Date.now();
  if (document.expiresAt && new Date(document.expiresAt).getTime() < now) return 'Document expired';
  if (document.effectiveAt && new Date(document.effectiveAt).getTime() > now) return 'Approved · not yet effective';
  return 'Document approved';
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-white">
        {title}
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        {description}
      </p>
    </div>
  );
}

function EmptyRecord({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 dark:border-zinc-700 dark:bg-zinc-900/60">
      <Icon
        aria-hidden="true"
        className="h-6 w-6 text-zinc-500 dark:text-zinc-400"
      />
      <h3 className="mt-3 text-base font-semibold text-zinc-900 dark:text-white">
        {title}
      </h3>
      <p className="mt-1 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-300">
        {description}
      </p>
    </div>
  );
}

export default function ProtocolClient() {
  const [facility, setFacility] = useState<FacilityContext | null>(null);
  const [propertyId, setPropertyId] = useState('');
  const [section, setSection] = useState<SectionId>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch('/api/facility/context', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error('Facility information could not be loaded.');
        return response.json() as Promise<FacilityContext>;
      })
      .then((data) => {
        const next = {
          properties: Array.isArray(data.properties) ? data.properties : [],
          serviceLevels: Array.isArray(data.serviceLevels)
            ? data.serviceLevels
            : [],
          documents: Array.isArray(data.documents) ? data.documents : [],
        };
        setFacility(next);
        setPropertyId((current) =>
          next.properties.some((item) => item.id === current)
            ? current
            : (next.properties[0]?.id ?? ''),
        );
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Facility information could not be loaded.',
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refreshKey]);

  const property = facility?.properties.find((item) => item.id === propertyId);
  const serviceLevels =
    facility?.serviceLevels.filter((item) => item.propertyId === propertyId) ??
    [];
  const documents =
    facility?.documents.filter((item) => item.propertyId === propertyId) ?? [];

  function renderSection() {
    if (section === 'overview')
      return (
        <>
          <SectionHeading
            title="Maintenance at a glance"
            description="Use your ticket for request-specific updates. Property commitments and supporting documents appear here only when approved records are available."
          />
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white px-5 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-zinc-900 dark:text-white">
                  Property service levels
                </p>
                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                  Approved response and resolution commitments.
                </p>
              </div>
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                {serviceLevels.length
                  ? `${serviceLevels.length} priority ${serviceLevels.length === 1 ? 'level' : 'levels'} available`
                  : 'No approved targets on file'}
              </span>
            </div>
            <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-zinc-900 dark:text-white">
                  Approved documents
                </p>
                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                  Property policies and supporting records.
                </p>
              </div>
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                {documents.length
                  ? `${documents.length} ${documents.length === 1 ? 'document' : 'documents'} available`
                  : 'No approved documents on file'}
              </span>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {[
              [
                'Submit a maintenance request',
                '/dashboard/tenant/maintenance/new',
              ],
              ['Review your requests', '/dashboard/tenant/maintenance'],
            ].map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="group flex min-h-14 items-center justify-between rounded-xl border border-zinc-200 bg-white p-4 text-sm font-semibold text-zinc-900 transition-colors hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              >
                <span>{label}</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            ))}
          </div>
        </>
      );

    if (section === 'service-levels')
      return (
        <>
          <SectionHeading
            title="Property service levels"
            description="Only approved commitments for the selected property appear below. Acknowledgement, dispatch, arrival and resolution are different events."
          />
          {serviceLevels.length === 0 ? (
            <EmptyRecord
              icon={CalendarClock}
              title="No approved service targets on file"
              description="Ask property management for the applicable service agreement. Your ticket remains the source for its recorded progress."
            />
          ) : (
            <div className="space-y-3">
              {priorities.map(({ id, label, tone }) => {
                const level = serviceLevels.find(
                  (item) => item.priority === id,
                );
                if (!level)
                  return (
                    <article
                      key={id}
                      className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-5 dark:border-zinc-700 dark:bg-zinc-900/60"
                    >
                      <h3 className={`text-base font-semibold ${tone}`}>
                        {label}
                      </h3>
                      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                        No approved target is on file for this priority.
                      </p>
                    </article>
                  );
                return (
                  <article
                    key={level.id}
                    className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className={`text-base font-semibold ${tone}`}>
                          {label}
                        </h3>
                        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                          {level.qualifyingConditions ||
                            'Qualifying conditions not specified in this record.'}
                        </p>
                      </div>
                      {level.agreementReference && (
                        <span className="text-xs text-zinc-600 dark:text-zinc-300">
                          Agreement {level.agreementReference}
                        </span>
                      )}
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-zinc-200 pt-4 sm:grid-cols-3 dark:border-zinc-800">
                      {(
                        [
                          ['Acknowledgement', level.acknowledgementMinutes],
                          ['Assessment', level.assessmentMinutes],
                          ['Dispatch', level.dispatchMinutes],
                          ['Arrival', level.arrivalMinutes],
                          ['Resolution', level.resolutionMinutes],
                        ] as const
                      ).map(([term, minutes]) => (
                        <div key={term}>
                          <dt className="text-xs text-zinc-600 dark:text-zinc-300">
                            {term}
                          </dt>
                          <dd className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-white">
                            {targetLabel(minutes)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                      {[
                        ['Hours', level.businessHours],
                        ['Escalation', level.escalationConditions],
                        ['Exclusions', level.exclusions],
                      ].map(([term, value]) => (
                        <div key={term}>
                          <dt className="font-medium text-zinc-900 dark:text-white">
                            {term}
                          </dt>
                          <dd className="text-zinc-600 dark:text-zinc-300">
                            {value || 'Not specified'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                );
              })}
            </div>
          )}
          <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
            A target is a documented commitment, not proof that an action
            occurred. Ticket deadlines require recorded coverage hours. Check the
            ticket timeline for actual updates.
          </p>
        </>
      );

    if (section === 'workflow')
      return (
        <>
          <SectionHeading
            title="How a request moves forward"
            description="These stages explain information a maintenance record can hold. Only events actually recorded on a ticket should appear as completed steps."
          />
          <ol className="space-y-3">
            {stages.map(([title, summary, detail], index) => (
              <li
                key={title}
                className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                      {title}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                      {summary}
                    </p>
                    <details className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                      <summary className="cursor-pointer font-medium text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-300">
                        More detail
                      </summary>
                      <p className="mt-2 max-w-2xl leading-6">{detail}</p>
                    </details>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      );

    if (section === 'contractors')
      return (
        <>
          <SectionHeading
            title="Contractor standards"
            description="An assignment and a verification are separate records. Your ticket should identify a service provider when one has been appointed."
          />
          <EmptyRecord
            icon={ShieldCheck}
            title="No contractor verification register is available here"
            description="A provider must not be described as verified without evidence. Ask property management for the checks relevant to the job before granting access."
          />
          <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="font-semibold text-zinc-900 dark:text-white">
              What a verification record should explain
            </h3>
            <ul className="mt-3 grid gap-2 text-sm leading-6 text-zinc-600 sm:grid-cols-2 dark:text-zinc-300">
              {[
                'Business registration and identity, where applicable',
                'Trade qualifications and relevant experience',
                'Service categories and locations',
                'Insurance and contract status, where required',
                'Verification date and responsible reviewer',
                'The provider linked to the specific ticket',
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <ChevronRight
                    aria-hidden="true"
                    className="mt-1 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </>
      );

    if (section === 'warranties')
      return (
        <>
          <SectionHeading
            title="Warranty and quality assurance"
            description="Repair warranties depend on the specific repair and its supporting agreement. No standard duration applies to every job."
          />
          <EmptyRecord
            icon={FileCheck2}
            title="No repair warranty register is available here"
            description="If a completed repair includes a warranty, ask for the provider, covered work, dates, exclusions, claim process and supporting document on the original ticket."
          />
          <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="font-semibold text-zinc-900 dark:text-white">
              If a repair is still unresolved
            </h3>
            <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
              Open the original request and describe what remains wrong. Keep
              photographs only when safe to take them.
            </p>
            <Link
              href="/dashboard/tenant/maintenance"
              className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-300"
            >
              View maintenance requests <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </>
      );

    if (section === 'responsibilities')
      return (
        <>
          <SectionHeading
            title="Who may be responsible?"
            description="These are examples. Your tenancy agreement, service-charge terms, building arrangements and applicable law determine actual responsibility."
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="font-semibold text-zinc-900 dark:text-white">
                Often considered under shared services
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                <li>Common areas and shared access systems</li>
                <li>Shared water and electrical infrastructure</li>
                <li>Main building systems</li>
                <li>
                  Structural work when the agreement assigns it to the property
                </li>
              </ul>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="font-semibold text-zinc-900 dark:text-white">
                Often considered a tenant responsibility
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                <li>Damage caused by misuse</li>
                <li>Tenant-owned appliances</li>
                <li>Internal consumables covered by the agreement</li>
                <li>Unauthorised modifications</li>
              </ul>
            </div>
          </div>
          <div className="mt-5 rounded-xl bg-zinc-100 p-5 dark:bg-zinc-800/70">
            <h3 className="font-semibold text-zinc-900 dark:text-white">
              If a charge is disputed
            </h3>
            <p className="mt-1 text-sm leading-6 text-zinc-700 dark:text-zinc-200">
              Request the agreement clause, reason, supporting evidence and
              itemised cost. Ask who made the decision and how to seek review. A
              maintenance category alone does not establish liability.
            </p>
          </div>
        </>
      );

    if (section === 'documents')
      return (
        <>
          <SectionHeading
            title="Approved documents and revisions"
            description="Only documents approved for your selected property are listed. A certification belongs to the organisation named in its supporting record."
          />
          {documents.length === 0 ? (
            <EmptyRecord
              icon={FileText}
              title="No approved documents available"
              description="Property management has not published an approved facility policy, service agreement or safety document for this property in Propatibox."
            />
          ) : (
            <div className="space-y-3">
              {documents.map((document) => (
                <article
                  key={document.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                        {document.type.replace(/_/g, ' ')}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-zinc-900 dark:text-white">
                        {document.title}
                      </h3>
                    </div>
                    <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                      {documentStatus(document)}
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 text-sm sm:grid-cols-3">
                    {[
                      ['Reference', document.reference],
                      ['Revision', document.revision],
                      ['Effective', dateLabel(document.effectiveAt)],
                      ['Last updated', dateLabel(document.updatedAt)],
                      [
                        'Responsible organisation',
                        document.responsibleOrganisation,
                      ],
                      ['Issuer', document.issuingOrganisation],
                      [
                        'Certificate or registration',
                        document.certificateNumber,
                      ],
                      ['Scope', document.scope],
                      [
                        'Issued',
                        document.issuedAt ? dateLabel(document.issuedAt) : null,
                      ],
                      [
                        'Expires',
                        document.expiresAt
                          ? dateLabel(document.expiresAt)
                          : null,
                      ],
                      ['Verification source', document.verificationSource],
                    ]
                      .filter(([, value]) => value != null)
                      .map(([term, value]) => (
                        <div key={term}>
                          <dt className="text-zinc-600 dark:text-zinc-300">
                            {term}
                          </dt>
                          <dd className="font-medium text-zinc-900 dark:text-white">
                            {value || 'Not supplied'}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  {document.downloadUrl && (
                    <a
                      href={document.downloadUrl}
                      className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-300"
                    >
                      <Download className="h-4 w-4" />
                      Download document
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}
          <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
            Drafts are not displayed as active policy. Ask property management
            for a revision history when a newer version is under review.
          </p>
        </>
      );

    return (
      <>
        <SectionHeading
          title="Emergency support"
          description="Immediate danger needs direct contact with public emergency services. A maintenance ticket is for follow-up after everyone is safe."
        />
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-900/70 dark:bg-red-950/20">
          <h3 className="font-semibold text-red-900 dark:text-red-200">
            Protect life first
          </h3>
          <p className="mt-1 text-sm leading-6 text-red-900 dark:text-red-200">
            Move away from danger and warn others if safe. Call public emergency
            services. Never enter a dangerous area to take photos or collect
            evidence.
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Button
            asChild
            className="min-h-11 bg-red-700 text-white hover:bg-red-800"
          >
            <Link href="/dashboard/tenant/maintenance/emergency">
              <PhoneCall className="mr-2 h-4 w-4" />
              Open emergency support
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/tenant/maintenance/new">
              Submit a standard request
            </Link>
          </Button>
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-[1240px] space-y-6 pb-28 sm:pb-12">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-300"
      >
        <Link
          href="/dashboard/tenant"
          className="hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:text-emerald-300"
        >
          Dashboard
        </Link>
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
        <Link
          href="/dashboard/tenant/maintenance"
          className="hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:text-emerald-300"
        >
          Maintenance
        </Link>
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
        <span
          aria-current="page"
          className="font-medium text-zinc-900 dark:text-white"
        >
          Protocol
        </span>
      </nav>
      <header className="flex flex-col gap-5 rounded-xl border border-zinc-200 bg-white p-5 sm:p-7 lg:flex-row lg:items-start lg:justify-between dark:border-zinc-800 dark:bg-zinc-900">
        <div className="max-w-2xl">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-zinc-900 sm:text-[32px] dark:text-white">
            Maintenance Protocol &amp; Facility Standards
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 sm:text-base dark:text-zinc-300">
            Understand how maintenance requests are assessed, assigned,
            completed and verified across your registered properties.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row lg:shrink-0">
          <Button
            asChild
            className="min-h-11 bg-primary text-white hover:bg-primary/90"
          >
            <Link href="/dashboard/tenant/maintenance/new">
              <Wrench className="mr-2 h-4 w-4" />
              New request
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/tenant/maintenance">My requests</Link>
          </Button>
        </div>
      </header>
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]"
        >
          <div className="h-64 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-64 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-800">
            <span className="sr-only">Loading facility information</span>
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/20"
        >
          <h2 className="font-semibold text-red-900 dark:text-red-200">
            Facility information is unavailable
          </h2>
          <p className="mt-1 text-sm text-red-800 dark:text-red-200">{error}</p>
          <Button
            variant="outline"
            className="mt-4 min-h-10"
            onClick={() => setRefreshKey((key) => key + 1)}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-zinc-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900">
            <label
              htmlFor="protocol-property"
              className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white"
            >
              <MapPin className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Property context
            </label>
            {facility?.properties.length ? (
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  id="protocol-property"
                  value={propertyId}
                  onChange={(event) => setPropertyId(event.target.value)}
                  className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:max-w-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                >
                  {facility.properties.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.unitLabel ? ` · ${item.unitLabel}` : ''}
                    </option>
                  ))}
                </select>
                {property?.address && (
                  <span className="text-sm text-zinc-600 dark:text-zinc-300">
                    {property.address}
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                No registered property is linked to this account.
                Property-specific commitments and documents are unavailable.
              </p>
            )}
          </div>
          <div className="grid min-w-0 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
            <nav
              aria-label="Protocol sections"
              className="hidden rounded-xl border border-zinc-200 bg-white p-2 lg:block dark:border-zinc-800 dark:bg-zinc-900"
            >
              {sections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  aria-current={section === id ? 'page' : undefined}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${section === id ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-300' : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'}`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {label}
                </button>
              ))}
            </nav>
            <div className="min-w-0">
              <label
                htmlFor="protocol-section"
                className="mb-2 block text-sm font-semibold text-zinc-900 lg:hidden dark:text-white"
              >
                Explore this guide
              </label>
              <select
                id="protocol-section"
                value={section}
                onChange={(event) =>
                  setSection(event.target.value as SectionId)
                }
                className="mb-4 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
              >
                {sections.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div id="protocol-content" className="min-w-0">
                {renderSection()}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
