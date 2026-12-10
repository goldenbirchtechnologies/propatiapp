'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  Flame,
  HeartPulse,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type PropertyContact = {
  id: string;
  name: string;
  role: string;
  phone: string;
  source?: string | null;
  verifiedAt?: string | null;
};

type SafetyProfile = {
  accessInstructions?: string | null;
  fireEscapeRoutes?: string | null;
  assemblyPoint?: string | null;
  fireEquipment?: string | null;
  electricalIsolation?: string | null;
  waterShutoff?: string | null;
  gasShutoff?: string | null;
  verifiedAt?: string | null;
};

type Location = {
  id: string;
  name?: string;
  title?: string;
  address: string;
  unitLabel?: string | null;
  emergencyContacts: PropertyContact[];
  safetyProfile?: SafetyProfile | null;
  approvedMap?: { url: string; title: string; approvedAt?: string | null } | null;
};

type Incident = {
  id: string;
  reference: string;
  category: string;
  locationId: string;
  occurredAt: string;
  createdAt: string;
  status?: string | null;
};

type IncidentPagination = { page: number; total: number; totalPages: number };

const nationalSource = 'https://ncc.gov.ng/node/3132';
const lagosSource = 'https://citizensgate.lagosstate.gov.ng/';
const sourceChecked = '10 Dec 2026';

const emergencyExamples = [
  {
    title: 'Fire or smoke',
    description: 'Visible flames, smoke, or a burning smell where people may be at risk.',
    icon: Flame,
  },
  {
    title: 'Gas leak',
    description: 'A suspected gas leak or strong gas odour. Leave the area and call for help.',
    icon: AlertTriangle,
  },
  {
    title: 'Electrical danger',
    description: 'Arcing, exposed live wires, or an electrical fire risk.',
    icon: ShieldAlert,
  },
  {
    title: 'Major flooding',
    description: 'Fast-moving water or a serious leak threatening people or electrical systems.',
    icon: AlertTriangle,
  },
  {
    title: 'Structural instability',
    description: 'A collapse, falling material, or signs that part of a building may fail.',
    icon: Building2,
  },
  {
    title: 'Lift entrapment',
    description: 'Someone trapped in a lift or unable to exit safely.',
    icon: ShieldAlert,
  },
  {
    title: 'Severe infrastructure failure',
    description: 'A building system failure creating immediate danger to occupants.',
    icon: AlertTriangle,
  },
  {
    title: 'Other immediate threat',
    description: 'Any situation where someone faces immediate risk of serious harm.',
    icon: HeartPulse,
  },
];

const responseSteps = [
  ['Protect life', 'Move away from danger and warn others if it is safe to do so.'],
  [
    'Call public emergency services',
    'Dial 112 nationwide, or 767 in Lagos, and give your location.',
  ],
  ['Notify property management', 'Use a verified property contact below if one is available.'],
  [
    'Follow responder instructions',
    'Follow directions from emergency responders. Do not re-enter an unsafe area.',
  ],
  [
    'Record the incident when safe',
    'Submit an incident report after the immediate danger has been addressed.',
  ],
] as const;

const incidentCategories = [
  ['fire_smoke', 'Fire or smoke'],
  ['gas_leak', 'Gas leak'],
  ['electrical', 'Electrical danger'],
  ['flooding', 'Major flooding'],
  ['structural', 'Structural danger'],
  ['lift_entrapment', 'Lift entrapment'],
  ['medical', 'Medical emergency'],
  ['security', 'Security threat'],
  ['other', 'Other emergency'],
] as const;

const fieldClass =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition-colors focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white';
const cardClass =
  'rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900';
const callClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900';

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

async function responseError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return typeof body?.error === 'string' ? body.error : fallback;
}

function SectionHeading({
  id,
  title,
  description,
}: {
  id?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-1">
      <h2 id={id} className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-white">
        {title}
      </h2>
      {description && (
        <p className="max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          {description}
        </p>
      )}
    </div>
  );
}

export default function TenantEmergencyClient() {
  const submissionKey = useRef('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] = useState('');
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPagination, setHistoryPagination] = useState<IncidentPagination | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [peopleAffected, setPeopleAffected] = useState('');
  const [servicesContacted, setServicesContacted] = useState('');
  const [additionalInformation, setAdditionalInformation] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState('');
  const [uploadProgress, setUploadProgress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdReference, setCreatedReference] = useState('');

  const loadContext = useCallback(async () => {
    setContextLoading(true);
    setContextError('');
    try {
      const response = await fetch('/api/facility/context', { cache: 'no-store' });
      if (!response.ok)
        throw new Error(
          await responseError(response, 'Property safety information could not be loaded.')
        );
      const data = await response.json();
      const available = Array.isArray(data.locations) ? (data.locations as Location[]) : [];
      setLocations(available);
      if (available.length === 0) setReportOpen(false);
      setSelectedLocationId((current) =>
        available.some((item) => item.id === current) ? current : (available[0]?.id ?? '')
      );
    } catch (error) {
      setLocations([]);
      setSelectedLocationId('');
      setReportOpen(false);
      setContextError(
        error instanceof Error ? error.message : 'Property safety information could not be loaded.'
      );
    } finally {
      setContextLoading(false);
    }
  }, []);

  const loadIncidents = useCallback(async (page = 1) => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const response = await fetch(`/api/facility/incidents?page=${page}&limit=20`, {
        cache: 'no-store',
      });
      if (!response.ok)
        throw new Error(await responseError(response, 'Incident history could not be loaded.'));
      const data = await response.json();
      setIncidents(Array.isArray(data.incidents) ? (data.incidents as Incident[]) : []);
      setHistoryPage(page);
      setHistoryPagination(
        data.pagination && typeof data.pagination.totalPages === 'number'
          ? (data.pagination as IncidentPagination)
          : null
      );
    } catch (error) {
      setIncidents([]);
      setHistoryPagination(null);
      setHistoryError(
        error instanceof Error ? error.message : 'Incident history could not be loaded.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContext();
    void loadIncidents(1);
  }, [loadContext, loadIncidents]);

  const selectedLocation = useMemo(
    () => locations.find((item) => item.id === selectedLocationId),
    [locations, selectedLocationId]
  );
  const contacts = selectedLocation?.emergencyContacts ?? [];
  const deskContact = contacts.find((item) => /facility|emergency|estate desk/i.test(item.role));
  const managementContact = contacts.find((item) =>
    /management|manager|coordinator/i.test(item.role)
  );
  const profile = selectedLocation?.safetyProfile;
  const safetyDetails = [
    ['Building access', profile?.accessInstructions],
    ['Fire escape routes', profile?.fireEscapeRoutes],
    ['Assembly point', profile?.assemblyPoint],
    ['Fire equipment', profile?.fireEquipment],
    ['Electrical isolation', profile?.electricalIsolation],
    ['Water shut-off', profile?.waterShutoff],
    ['Gas shut-off', profile?.gasShutoff],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  function addFiles(list: FileList | null) {
    if (!list) return;
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    const incoming = Array.from(list);
    if (evidenceFiles.length + incoming.length > 5) {
      setFormError('You can attach up to five files.');
      return;
    }
    const invalid = incoming.find(
      (file) => !allowed.has(file.type) || file.size === 0 || file.size > 10 * 1024 * 1024
    );
    if (invalid) {
      setFormError(`${invalid.name}: choose a JPG, PNG, WebP or PDF under 10 MB.`);
      return;
    }
    setFormError('');
    setEvidenceFiles((current) => [...current, ...incoming]);
  }

  async function submitIncident(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError('');
    setCreatedReference('');
    if (!selectedLocationId || !category || description.trim().length < 20 || !occurredAt) {
      setFormError(
        'Choose a property and category, enter at least 20 characters, and add the incident date and time.'
      );
      return;
    }
    const when = new Date(occurredAt);
    if (Number.isNaN(when.getTime()) || when.getTime() > Date.now()) {
      setFormError('Enter a valid incident time that is not in the future.');
      return;
    }
    if (
      peopleAffected !== '' &&
      (!Number.isInteger(Number(peopleAffected)) ||
        Number(peopleAffected) < 0 ||
        Number(peopleAffected) > 10000)
    ) {
      setFormError('People affected must be a whole number from 0 to 10,000.');
      return;
    }
    setSubmitting(true);
    if (!submissionKey.current) submissionKey.current = crypto.randomUUID();
    const evidenceIds: string[] = [];
    try {
      for (let index = 0; index < evidenceFiles.length; index += 1) {
        setUploadProgress(`Uploading evidence ${index + 1} of ${evidenceFiles.length}…`);
        const uploadBody = new FormData();
        uploadBody.set('file', evidenceFiles[index]);
        uploadBody.set('kind', 'incident');
        const uploadResponse = await fetch('/api/facility/evidence', {
          method: 'POST',
          body: uploadBody,
        });
        if (!uploadResponse.ok)
          throw new Error(
            await responseError(
              uploadResponse,
              'Evidence upload failed. Remove the file or try again.'
            )
          );
        const uploadData = await uploadResponse.json();
        if (typeof uploadData.evidence?.id !== 'string')
          throw new Error('The evidence upload could not be confirmed.');
        evidenceIds.push(uploadData.evidence.id);
      }
      setUploadProgress('Saving incident report…');
      const response = await fetch('/api/facility/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationId: selectedLocationId,
          category,
          description: description.trim(),
          occurredAt: when.toISOString(),
          peopleAffected: peopleAffected === '' ? null : Number(peopleAffected),
          emergencyServicesContacted: servicesContacted.trim() || null,
          additionalInformation: additionalInformation.trim() || null,
          evidenceIds,
          submissionKey: submissionKey.current,
        }),
      });
      if (!response.ok)
        throw new Error(
          await responseError(response, 'The incident could not be saved. Try again.')
        );
      const data = await response.json();
      if (data.duplicate) {
        await Promise.allSettled(evidenceIds.map((id) => fetch(`/api/facility/evidence/${id}`, { method: 'DELETE' })));
      }
      if (typeof data.incident?.reference !== 'string')
        throw new Error(
          'The incident could not be confirmed. Check your history before trying again.'
        );
      setCreatedReference(data.incident.reference);
      submissionKey.current = '';
      setCategory('');
      setDescription('');
      setOccurredAt('');
      setPeopleAffected('');
      setServicesContacted('');
      setAdditionalInformation('');
      setEvidenceFiles([]);
      setReportOpen(false);
      void loadIncidents(1);
    } catch (error) {
      // Uploads are owned by the tenant but unattached until the report saves.
      // An attached upload cannot be deleted by this route, so cleanup is safe
      // even if the report was saved but its confirmation response was lost.
      await Promise.allSettled(
        evidenceIds.map((id) =>
          fetch(`/api/facility/evidence/${encodeURIComponent(id)}`, { method: 'DELETE' })
        )
      );
      setFormError(error instanceof Error ? error.message : 'The incident could not be saved.');
    } finally {
      setUploadProgress('');
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 pb-16 text-zinc-900 dark:text-zinc-100">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
      >
        <Link
          className="rounded-sm hover:text-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:text-emerald-400"
          href="/dashboard/tenant/maintenance"
        >
          Facility &amp; Services
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-zinc-900 dark:text-white">
          Emergency support
        </span>
      </nav>

      <header className="flex flex-col gap-5 border-b border-zinc-200 pb-6 dark:border-zinc-800 md:flex-row md:items-start md:justify-between">
        <div className="max-w-3xl">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400">
            <ShieldAlert aria-hidden="true" className="h-6 w-6" />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            24/7 Emergency Support
          </h1>
          <p className="mt-2 text-base leading-7 text-zinc-600 dark:text-zinc-300">
            Access verified public emergency services and your property’s facility emergency
            contacts.
          </p>
        </div>
        <Link
          href="/dashboard/tenant/maintenance"
          className="inline-flex min-h-10 items-center gap-2 self-start rounded-md px-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
        >
          Maintenance requests <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </header>

      <section
        aria-labelledby="immediate-danger"
        className="rounded-xl bg-red-700 p-5 text-white dark:bg-red-900 sm:p-6"
      >
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <h2 id="immediate-danger" className="flex items-center gap-2 text-xl font-semibold">
              <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" /> In immediate danger?
            </h2>
            <p className="mt-2 text-sm leading-6 text-red-50">
              Move to a safe place and call public emergency services first. A maintenance ticket or
              incident report does not contact emergency responders.
            </p>
          </div>
          <a
            className={`${callClass} shrink-0 bg-white text-red-800 hover:bg-red-50 focus-visible:ring-white`}
            href="tel:112"
          >
            <Phone aria-hidden="true" className="h-5 w-5" /> Call public emergency services · 112
          </a>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <section aria-labelledby="public-services" className={`${cardClass} p-5 sm:p-6`}>
          <SectionHeading
            id="public-services"
            title="Public emergency services"
            description="These public numbers route calls to the appropriate responders. The service you need depends on the incident and your location."
          />
          <div className="mt-5 divide-y divide-zinc-200 dark:divide-zinc-800">
            <div className="flex flex-col gap-4 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h3 className="font-semibold">National emergency line</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                  Nigerian Communications Commission · police, fire, ambulance and other responders
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Source:{' '}
                  <a
                    className="underline underline-offset-2 hover:text-emerald-700"
                    href={nationalSource}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    NCC emergency centres{' '}
                    <ExternalLink aria-label="opens in new tab" className="inline h-3 w-3" />
                  </a>{' '}
                  · Checked {sourceChecked}
                </p>
              </div>
              <a
                href="tel:112"
                className={`${callClass} bg-red-700 text-white hover:bg-red-800 focus-visible:ring-red-700`}
              >
                <Phone aria-hidden="true" className="h-4 w-4" /> Call 112
              </a>
            </div>
            <div className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h3 className="font-semibold">Lagos State emergency response</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                  Lagos State Government / LASEMA · emergencies within Lagos
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Source:{' '}
                  <a
                    className="underline underline-offset-2 hover:text-emerald-700"
                    href={lagosSource}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Lagos State Government{' '}
                    <ExternalLink aria-label="opens in new tab" className="inline h-3 w-3" />
                  </a>{' '}
                  · Checked {sourceChecked}
                </p>
              </div>
              <a
                href="tel:767"
                className={`${callClass} border border-red-700 text-red-800 hover:bg-red-50 focus-visible:ring-red-700 dark:text-red-300 dark:hover:bg-red-500/10`}
              >
                <Phone aria-hidden="true" className="h-4 w-4" /> Call 767
              </a>
            </div>
          </div>
          <div className="mt-2 rounded-lg bg-zinc-50 p-4 text-sm leading-6 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            <strong className="font-semibold">Fire, medical or police help:</strong> Call 112 and
            tell the operator which response is needed. Lagos residents can also call 767. These are
            shared public emergency lines, not direct agency extensions.
          </div>
        </section>

        <section aria-labelledby="property-contacts" className={`${cardClass} p-5 sm:p-6`}>
          <SectionHeading
            id="property-contacts"
            title="Property emergency contacts"
            description="Only contacts recorded and verified for your registered property appear here."
          />
          {contextLoading ? (
            <div className="mt-5 space-y-3" aria-label="Loading property contacts">
              <div className="h-10 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-20 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-800" />
            </div>
          ) : contextError ? (
            <div
              role="alert"
              className="mt-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <p>{contextError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void loadContext()}
              >
                Try again
              </Button>
            </div>
          ) : locations.length === 0 ? (
            <p className="mt-5 rounded-lg bg-zinc-50 p-4 text-sm leading-6 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              No registered property is available for this account. Public emergency services remain
              available above.
            </p>
          ) : (
            <>
              <div className="mt-5">
                <Label htmlFor="emergency-location">Property</Label>
                <select
                  id="emergency-location"
                  className={`${fieldClass} mt-2`}
                  value={selectedLocationId}
                  onChange={(event) => setSelectedLocationId(event.target.value)}
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name ?? location.title ?? 'Registered property'}
                      {location.unitLabel ? ` · ${location.unitLabel}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4 space-y-3">
                {contacts.length === 0 ? (
                  <p className="rounded-lg bg-zinc-50 p-4 text-sm leading-6 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    A verified property emergency desk has not been recorded for this property. Call
                    112 or 767 for immediate danger.
                  </p>
                ) : (
                  contacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <h3 className="font-semibold">{contact.name}</h3>
                          <p className="text-sm text-zinc-600 dark:text-zinc-300">
                            {contact.role.replace(/_/g, ' ')}
                          </p>
                          {(contact.source || contact.verifiedAt) && (
                            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                              {contact.source && /^https:\/\//i.test(contact.source) ? (
                                <a
                                  className="underline underline-offset-2 hover:text-emerald-700"
                                  href={contact.source}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Contact source
                                </a>
                              ) : (
                                contact.source && `Source: ${contact.source}`
                              )}
                              {contact.source && contact.verifiedAt && ' · '}
                              {contact.verifiedAt && `Verified ${formatDate(contact.verifiedAt)}`}
                            </p>
                          )}
                        </div>
                        <a
                          className={`${callClass} border border-emerald-700 text-emerald-800 hover:bg-emerald-50 focus-visible:ring-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-500/10`}
                          href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}
                          aria-label={`Call ${contact.name} at ${contact.phone}`}
                        >
                          <Phone aria-hidden="true" className="h-4 w-4" /> {contact.phone}
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {deskContact && (
                  <a
                    className={`${callClass} bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:ring-emerald-700`}
                    href={`tel:${deskContact.phone.replace(/[^+\d]/g, '')}`}
                  >
                    <Phone aria-hidden="true" className="h-4 w-4" /> Call property emergency desk
                  </a>
                )}
                {managementContact && managementContact.id !== deskContact?.id && (
                  <a
                    className={`${callClass} border border-zinc-300 text-zinc-900 hover:bg-zinc-50 focus-visible:ring-zinc-600 dark:border-zinc-700 dark:text-white dark:hover:bg-zinc-800`}
                    href={`tel:${managementContact.phone.replace(/[^+\d]/g, '')}`}
                  >
                    Contact property management
                  </a>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="emergency-examples" className="space-y-5">
        <SectionHeading
          id="emergency-examples"
          title="What qualifies as an emergency?"
          description="Call public emergency services for immediate threats to life or safety. Leave the affected area when it is safe to do so."
        />
        <div className="grid gap-x-8 sm:grid-cols-2">
          {emergencyExamples.map((example) => (
            <div
              key={example.title}
              className="flex gap-3 border-t border-zinc-200 py-4 dark:border-zinc-800"
            >
              <example.icon
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400"
              />
              <div>
                <h3 className="font-semibold">{example.title}</h3>
                <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                  {example.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
        <section className={`${cardClass} p-5 sm:p-6`}>
          <SectionHeading
            title="Respond safely"
            description="Take these steps in order when an emergency occurs."
          />
          <ol className="mt-5 space-y-4">
            {responseSteps.map(([title, detail], index) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-white">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                    {detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-lg bg-red-50 p-4 text-sm font-medium leading-6 text-red-900 dark:bg-red-500/10 dark:text-red-200">
            Never put yourself in danger to take photographs, collect documents or submit a report.
          </p>
        </section>
        <aside className={`${cardClass} flex flex-col justify-between gap-5 p-5 sm:p-6`}>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Routine maintenance</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
              Minor leaks, cosmetic damage, broken fixtures, air-conditioning faults and general
              repairs can be submitted as standard maintenance requests.
            </p>
          </div>
          <Link
            className={`${callClass} bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:ring-emerald-700`}
            href="/dashboard/tenant/maintenance/new"
          >
            Submit standard maintenance request{' '}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </aside>
      </div>

      <section className="space-y-5">
        <SectionHeading
          title="Your property safety information"
          description="Use the details recorded for your registered property. Contact management if any safety information is missing or outdated."
        />
        {contextLoading ? (
          <div
            className={`${cardClass} h-40 animate-pulse`}
            aria-label="Loading property safety information"
          />
        ) : contextError ? (
          <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
            Property safety information is unavailable right now.
          </p>
        ) : selectedLocation ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className={`${cardClass} p-5 sm:p-6`}>
              <div className="flex items-start gap-3">
                <MapPin
                  aria-hidden="true"
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                />
                <div>
                  <h3 className="font-semibold">
                    {selectedLocation.name ?? selectedLocation.title ?? 'Registered property'}
                    {selectedLocation.unitLabel && ` · ${selectedLocation.unitLabel}`}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                    {selectedLocation.address}
                  </p>
                </div>
              </div>
              {safetyDetails.length > 0 ? (
                <dl className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
                  {safetyDetails.map(([label, value]) => (
                    <div key={label} className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
                      <dt className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                        {label}
                      </dt>
                      <dd className="text-sm leading-6 text-zinc-900 dark:text-zinc-100">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-6 rounded-lg bg-zinc-50 p-4 text-sm leading-6 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  No approved building safety details have been recorded for this property.
                </p>
              )}
              {profile?.verifiedAt && (
                <p className="mt-4 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <ShieldCheck aria-hidden="true" className="h-4 w-4" /> Last verified{' '}
                  {formatDate(profile.verifiedAt)}
                </p>
              )}
            </div>
            <div className={`${cardClass} flex flex-col justify-between gap-5 p-5 sm:p-6`}>
              <div>
                <h3 className="flex items-center gap-2 font-semibold">
                  <FileText
                    aria-hidden="true"
                    className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                  />{' '}
                  Emergency evacuation map
                </h3>
                {selectedLocation.approvedMap ? (
                  <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                    {selectedLocation.approvedMap.title}
                    {selectedLocation.approvedMap.approvedAt &&
                      ` · Approved ${formatDate(selectedLocation.approvedMap.approvedAt)}`}
                  </p>
                ) : (
                  <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                    An approved emergency safety map is not available for this property. Ask
                    property management for the current evacuation plan.
                  </p>
                )}
              </div>
              {selectedLocation.approvedMap && (
                <a
                  className={`${callClass} border border-emerald-700 text-emerald-800 hover:bg-emerald-50 focus-visible:ring-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-500/10`}
                  href={selectedLocation.approvedMap.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open approved safety map <ExternalLink aria-hidden="true" className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <p className={`${cardClass} p-5 text-sm text-zinc-600 dark:text-zinc-300`}>
            No registered property safety profile is available for this account.
          </p>
        )}
      </section>

      <section className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            title="Incident reports"
            description="After the immediate danger has been addressed, record what happened for your property management history. This form does not dispatch responders."
          />
          <Button
            type="button"
            className="min-h-11 self-start bg-emerald-700 px-4 text-white hover:bg-emerald-800"
            onClick={() => {
              setReportOpen((current) => !current);
              setFormError('');
            }}
            disabled={locations.length === 0 || contextLoading}
          >
            {' '}
            {reportOpen ? 'Close report form' : 'Report an incident'}{' '}
          </Button>
        </div>
        {createdReference && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
          >
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>
              Incident report saved. Your reference is <strong>{createdReference}</strong>. Keep it
              for follow-up with property management.
            </span>
          </div>
        )}
        {locations.length === 0 && !contextLoading && !contextError && (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Incident reporting becomes available when a registered property is linked to your
            account.
          </p>
        )}
        {reportOpen && (
          <form onSubmit={submitIncident} className={`${cardClass} space-y-5 p-5 sm:p-6`}>
            <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-900 dark:bg-red-500/10 dark:text-red-200">
              Only complete this report when you are safe. Call 112 or 767 first for an active
              emergency.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="incident-property">
                  Property and unit <span aria-hidden="true">*</span>
                </Label>
                <select
                  id="incident-property"
                  required
                  className={`${fieldClass} mt-2`}
                  value={selectedLocationId}
                  onChange={(event) => setSelectedLocationId(event.target.value)}
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name ?? location.title ?? 'Registered property'}
                      {location.unitLabel ? ` · ${location.unitLabel}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="incident-category">
                  Incident category <span aria-hidden="true">*</span>
                </Label>
                <select
                  id="incident-category"
                  required
                  className={`${fieldClass} mt-2`}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">Choose a category</option>
                  {incidentCategories.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <Label htmlFor="incident-description">
                What happened? <span aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="incident-description"
                required
                minLength={20}
                maxLength={5000}
                rows={4}
                className="mt-2"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe the incident, the affected area and the immediate impact."
              />
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                At least 20 characters. Do not include sensitive details that are not needed for
                follow-up.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="incident-time">
                  Date and time of incident <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id="incident-time"
                  className="mt-2"
                  type="datetime-local"
                  required
                  value={occurredAt}
                  onChange={(event) => setOccurredAt(event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="incident-people">People affected (optional)</Label>
                <Input
                  id="incident-people"
                  className="mt-2"
                  type="number"
                  min="0"
                  max="10000"
                  value={peopleAffected}
                  onChange={(event) => setPeopleAffected(event.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="incident-services">Emergency services contacted (optional)</Label>
                <Input
                  id="incident-services"
                  className="mt-2"
                  maxLength={200}
                  value={servicesContacted}
                  onChange={(event) => setServicesContacted(event.target.value)}
                  placeholder="e.g. called 112"
                />
              </div>
              <div>
                <Label htmlFor="incident-notes">Additional information (optional)</Label>
                <Input
                  id="incident-notes"
                  className="mt-2"
                  maxLength={1000}
                  value={additionalInformation}
                  onChange={(event) => setAdditionalInformation(event.target.value)}
                  placeholder="Details useful for property management"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="incident-evidence">Evidence (optional)</Label>
              <label
                htmlFor="incident-evidence"
                className="mt-2 flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-5 text-center text-sm text-zinc-700 hover:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <UploadCloud
                  aria-hidden="true"
                  className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                />
                <span>Choose photographs or a PDF when it is safe</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  JPG, PNG, WebP or PDF · up to 5 files · 10 MB each
                </span>
              </label>
              <input
                id="incident-evidence"
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              {evidenceFiles.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {evidenceFiles.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-md bg-zinc-50 px-3 py-2 text-sm dark:bg-zinc-800"
                    >
                      <span className="min-w-0 truncate">
                        {file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB
                      </span>
                      <button
                        type="button"
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 text-red-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600 dark:text-red-400"
                        onClick={() =>
                          setEvidenceFiles((current) => current.filter((_, i) => i !== index))
                        }
                      >
                        <X aria-hidden="true" className="h-4 w-4" /> Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {formError && (
              <p
                role="alert"
                className="rounded-md bg-red-50 p-3 text-sm text-red-900 dark:bg-red-500/10 dark:text-red-200"
              >
                {formError}
              </p>
            )}
            {uploadProgress && (
              <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
                {uploadProgress}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <Button
                type="button"
                variant="outline"
                className="min-h-10"
                onClick={() => setReportOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="min-h-10 bg-emerald-700 text-white hover:bg-emerald-800"
                disabled={submitting}
              >
                {submitting ? 'Submitting…' : 'Submit incident report'}
              </Button>
            </div>
          </form>
        )}
        <div className={`${cardClass} p-5 sm:p-6`}>
          <h3 className="font-semibold">Your incident history</h3>
          {historyLoading ? (
            <div className="mt-4 space-y-2" aria-label="Loading incident history">
              <div className="h-12 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-800" />
              <div className="h-12 animate-pulse rounded-md bg-zinc-100 dark:bg-zinc-800" />
            </div>
          ) : historyError ? (
            <div role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
              <p>{historyError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => void loadIncidents(historyPage)}
              >
                Try again
              </Button>
            </div>
          ) : incidents.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
              No incident reports have been saved for your account.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
              {incidents.map((incident) => (
                <li
                  key={incident.id}
                  className="flex flex-col gap-1 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium">{incident.reference}</p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">
                      {incidentCategories.find(([value]) => value === incident.category)?.[1] ??
                        incident.category}{' '}
                      ·{' '}
                      {locations.find((location) => location.id === incident.locationId)?.name ??
                        'Registered property'}
                    </p>
                  </div>
                  <time
                    className="text-sm text-zinc-500 dark:text-zinc-400"
                    dateTime={incident.occurredAt}
                  >
                    {formatDateTime(incident.occurredAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
          {!historyLoading &&
            !historyError &&
            historyPagination &&
            historyPagination.totalPages > 1 && (
              <nav
                aria-label="Incident history pages"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800"
              >
                <span className="text-zinc-600 dark:text-zinc-300">
                  Page {historyPagination.page} of {historyPagination.totalPages} ·{' '}
                  {historyPagination.total} reports
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={historyPagination.page <= 1}
                    onClick={() => void loadIncidents(historyPagination.page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={historyPagination.page >= historyPagination.totalPages}
                    onClick={() => void loadIncidents(historyPagination.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </nav>
            )}
        </div>
      </section>

      <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
        Live responder dispatch, arrival estimates and location tracking are not available in
        Propatibox. Use public emergency numbers for immediate help.
      </p>
    </div>
  );
}
