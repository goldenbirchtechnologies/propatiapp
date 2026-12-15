'use client';

import { useTranslations } from 'next-intl';
import { Building2, Fingerprint, Files, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useKycStatus } from '@/lib/dojah-client';
import { Button } from '@/components/ui/button';
import DojahWidgetClient from '@/components/verification/DojahWidgetClient';
import {
  dateLabel,
  Fact,
  LoadState,
  request,
  ROOT,
  Section,
  SettingsPage,
  Status,
  useSettingsOrganization,
} from '@/components/estate-settings/shared';

interface Verification {
  id: string;
  type: string;
  overallStatus: string;
  createdAt: string;
  updatedAt: string;
  listing?: { title: string } | null;
  l1Status: string;
  l2Status: string;
  l3Status: string;
  l4Status: string;
  l5Status: string;
  l1SubmittedAt: string | null;
  reviewedAt: string | null;
  frozenReason: string | null;
}
interface BusinessRecord {
  id: string;
  status: string;
  companyName: string | null;
  cacNumber: string;
  submittedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  documents: unknown;
}
function documents(value: unknown): { name: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is { name: string; url: string } =>
      !!item &&
      typeof item.name === 'string' &&
      typeof item.url === 'string' &&
      /^https:\/\//i.test(item.url)
  );
}

export default function VerificationPage() {
  const copyText = useTranslations();

  const org = useSettingsOrganization();
  const kyc = useKycStatus();
  const query = useQuery({
    queryKey: ['estate-settings', 'verification', org.selected?.id],
    queryFn: () =>
      request<{ data: Verification[]; business: BusinessRecord[] }>(
        `/api/dashboard/estate-manager/verifications${org.selected ? `?orgId=${org.selected.id}` : ''}`
      ),
  });
  const latest = query.data?.business?.[0];
  const businessStatus = org.data?.verified ? 'verified' : latest?.status || 'not_started';
  const businessKnown = !org.selected || (!!org.data && !!query.data);
  const progressKnown = businessKnown && !!kyc.data && !kyc.error && !query.error;
  const completed =
    Number(kyc.data?.status === 'approved') +
    Number(businessStatus === 'verified' || businessStatus === 'approved');
  return (
    <SettingsPage
      title={copyText('navigation.verification')}
      description="Track your business and identity checks separately."
    >
      <div className="em-check-progress">
        <ShieldCheck size={30} />
        <div>
          <p className="font-medium">Account verification</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {progressKnown
              ? `${completed} of 2 requirements verified. ${completed === 2 ? 'Your business and identity checks are complete.' : 'Complete the outstanding checks below.'}`
              : 'Loading or unavailable verification status. Refresh the affected section to try again.'}
          </p>
        </div>
        {progressKnown && (
          <progress
            aria-label="Account verification"
            max={2}
            value={completed}
            className="h-2 w-full accent-primary sm:w-48"
          />
        )}
      </div>
      <div className="em-checks">
        <Section
          icon={<Building2 />}
          title={copyText('onboarding.businessVerification')}
          description="Registration and document review for your selected organization."
        >
          <LoadState
            loading={org.isFetching && !org.data}
            error={org.error || query.error}
            retry={() => {
              void org.refetch();
              void query.refetch();
            }}
          />
          {org.data && (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="font-medium">{org.data.name}</p>
                {query.data && <Status value={businessStatus} />}
              </div>
              <dl className="grid gap-5 sm:grid-cols-2">
                <Fact label={copyText('workspace.cacRegistrationNumber')} value={org.data.cacNumber} />
                <Fact label="Verified on" value={dateLabel(org.data.verifiedAt)} />
                {latest && (
                  <>
                    <Fact label={copyText('common.submitted')} value={dateLabel(latest.submittedAt)} />
                    <Fact label={copyText('discovery.reviewed')} value={dateLabel(latest.reviewedAt)} />
                  </>
                )}
              </dl>
              {latest?.rejectionReason && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-destructive/20 p-3 text-sm"
                >
                  <p className="font-semibold text-destructive">{copyText('common.actionRequired')}</p>
                  <p className="mt-1">{latest.rejectionReason}</p>
                </div>
              )}
              {!org.data.verified && (
                <p className="mt-5 text-sm leading-6 text-muted-foreground">
                  {!org.data.cacNumber
                    ? 'Add your CAC registration number in Organization Settings. '
                    : ''}
                  Business documents are submitted through the support team. Contact support for the
                  required documents, accepted formats, and resubmission instructions.
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <Button asChild variant="outline">
                  <Link href={`${ROOT}/organizations`}>Review business details</Link>
                </Button>
                {!org.data.verified && (
                  <Button asChild>
                    <Link href="/contact-us">
                      {latest?.status === 'rejected'
                        ? 'Contact support to resubmit'
                        : 'Contact verification support'}
                    </Link>
                  </Button>
                )}
                {latest && (
                  <Button
                    variant="ghost"
                    disabled={query.isFetching}
                    onClick={() => {
                      void query.refetch();
                      void org.refetch();
                    }}
                  >
                    Refresh status
                  </Button>
                )}
              </div>
            </>
          )}
          {!org.selected && (
            <>
              <p className="text-sm text-muted-foreground">
                Link an organization before starting its business verification.
              </p>
              <Button asChild className="mt-4">
                <Link href={`${ROOT}/organizations/new`}>{copyText('workspace.createOrganization')}</Link>
              </Button>
            </>
          )}
          {!!query.data?.business?.length && (
            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-semibold">Business review history</h3>
              <div className="mt-3 space-y-3">
                {query.data.business.map((record) => (
                  <details key={record.id} className="border-b border-border pb-3">
                    <summary className="cursor-pointer text-sm">
                      {dateLabel(record.submittedAt)} · {record.status.replace(/_/g, ' ')}
                    </summary>
                    <div className="mt-3 space-y-2 text-xs leading-5">
                      <p>CAC: {record.cacNumber}</p>
                      <p>Reviewed: {dateLabel(record.reviewedAt)}</p>
                      {record.rejectionReason && (
                        <p className="text-destructive">{record.rejectionReason}</p>
                      )}
                      {documents(record.documents).length ? (
                        documents(record.documents).map((file) => (
                          <a
                            key={file.url}
                            href={file.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block break-words text-primary underline"
                          >
                            {file.name}
                          </a>
                        ))
                      ) : (
                        <p className="text-muted-foreground">No document links recorded.</p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}
        </Section>
        <Section
          icon={<Fingerprint />}
          title="Personal identity verification"
          description="Complete your identity check securely with Dojah."
        >
          <LoadState
            loading={kyc.loading && !kyc.data}
            error={kyc.error ? new Error(kyc.error) : null}
            retry={kyc.reload}
          />
          {kyc.data && !kyc.error && (
            <>
              <Status value={kyc.data.status} />
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                Have your identity information ready. The secure verification flow will show the
                identity documents and checks required for your account.
              </p>
              {kyc.data.rejectionReason && (
                <p role="alert" className="mt-4 text-sm text-destructive">
                  {kyc.data.rejectionReason}
                </p>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {!['approved', 'requires_review'].includes(kyc.data.status) && (
                  <DojahWidgetClient
                    triggerLabel={
                      kyc.data.status === 'not_started'
                        ? 'Start Verification'
                        : kyc.data.status === 'rejected'
                          ? 'Retry identity verification'
                          : 'Continue Verification'
                    }
                    onComplete={() => {
                      void kyc.reload();
                    }}
                  />
                )}
                {kyc.data.status !== 'not_started' && (
                  <Button variant="outline" disabled={kyc.loading} onClick={kyc.reload}>
                    {kyc.loading ? 'Refreshing…' : 'Refresh status'}
                  </Button>
                )}
              </div>
              {kyc.data.status === 'requires_review' && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Your submission is awaiting review. You can check for updates here.
                </p>
              )}
              <details className="mt-6 border-t border-border pt-5">
                <summary className="cursor-pointer text-sm font-medium">
                  View verification details
                </summary>
                <dl className="mt-4 grid gap-5 sm:grid-cols-2">
                  <Fact label="Verified on" value={dateLabel(kyc.data.verifiedAt)} />
                  <Fact label="Last rejection" value={dateLabel(kyc.data.rejectedAt)} />
                  <Fact label="Verification reference" value={kyc.data.dojahRef} />
                </dl>
                <p className="mt-4 text-xs text-muted-foreground">
                  The most recent identity verification record is shown here.
                </p>
              </details>
            </>
          )}
        </Section>
      </div>
      <Section
        icon={<Files />}
        title="Property and professional verification"
        description="Review verification records associated with your account and selected organization."
      >
        <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />
        {query.data &&
          (query.data.data.length ? (
            <div className="divide-y divide-border">
              {query.data.data.map((record) => (
                <div
                  key={record.id}
                  className="flex flex-col justify-between gap-3 py-4 first:pt-0 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {record.listing?.title ||
                        `${record.type.charAt(0).toUpperCase()}${record.type.slice(1)} verification`}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {copyText('common.updated')} {dateLabel(record.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Status value={record.overallStatus} />
                  </div>
                  <details className="text-sm sm:max-w-xs">
                    <summary className="cursor-pointer font-medium text-primary">
                      {copyText('dashboard.viewDetails')}
                    </summary>
                    <dl className="mt-4 space-y-3">
                      {[
                        ['Documents', record.l1Status],
                        ['Identity match', record.l2Status],
                        ['Live video', record.l3Status],
                        ['Physical inspection', record.l4Status],
                        ['Certification', record.l5Status],
                      ].map(([label, value]) => (
                        <div key={label} className="flex items-center justify-between gap-4">
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd>
                            <Status value={value} />
                          </dd>
                        </div>
                      ))}
                      <Fact label="Documents submitted" value={dateLabel(record.l1SubmittedAt)} />
                      <Fact label={copyText('discovery.reviewed')} value={dateLabel(record.reviewedAt)} />
                    </dl>
                    {record.frozenReason && (
                      <p className="mt-4 text-xs text-destructive">{record.frozenReason}</p>
                    )}
                  </details>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No additional verification records yet.</p>
          ))}
      </Section>
    </SettingsPage>
  );
}
