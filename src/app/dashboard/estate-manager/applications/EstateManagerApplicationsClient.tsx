'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Users,
  Clock,
  CheckCircle,
  ShieldCheck,
  BadgeCheck,
  UserCheck,
  ClipboardList,
  FileText,
  ArrowRight,
  Plus,
  Building2,
} from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { StatusPill } from '@/components/estate-portfolio/primitives';
import {
  base,
  Workspace,
  Summary,
  Panel,
  Filter,
  Empty,
  NoResults,
} from '@/components/estate-tenancy/Workspace';

type ApplicationStatus = 'pending' | 'under_review' | 'accepted' | 'rejected' | 'withdrawn';
type ApplicationStage = 'submitted' | 'screening' | 'guarantor_pending' | 'approved' | 'rejected';

interface GuarantorData {
  name?: string;
  relationship?: string;
  occupation?: string;
  phone?: string;
  email?: string;
  address?: string;
  verified?: boolean;
}

interface Application {
  id: string;
  status: ApplicationStatus;
  stage?: ApplicationStage;
  message: string | null;
  landlordNotes: string | null;
  rejectionReason: string | null;
  requestedInfoAt: string | null;
  createdAt: string | Date;
  reviewedAt: string | Date | null;
  listing: {
    id: string;
    title: string;
    area: string;
    state: string;
    price: string;
    pricePeriod: string | null;
    images: { url: string }[];
  };
  tenant: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    avatarUrl: string | null;
    employmentStatus: string | null;
    employerName: string | null;
    jobTitle: string | null;
    yearlyIncome: string | null;
    profileBio: string | null;
    idVerified: boolean;
    ninVerified: boolean;
  };
  screeningStatus: Record<string, string>;
  guarantorData: GuarantorData;
  applicantDocuments: Array<Record<string, unknown>>;
}

function screeningPill(value: string) {
  const status = String(value || '').toLowerCase();
  if (['', 'not_started', 'none', 'false'].includes(status))
    return <StatusPill value="Not verified" tone="neutral" />;
  if (['approved', 'verified', 'true'].includes(status)) return <StatusPill value="Verified" />;
  return <StatusPill value="Pending" />;
}

export default function EstateManagerApplicationsClient({
  applications,
  unit,
}: {
  applications: Application[];
  unit?: { id: string; unitNumber: string };
}) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [listingFilter, setListingFilter] = useState('all');

  const uniqueListings = Array.from(
    new Map(
      applications.filter((a) => a && a.listing && a.listing.id).map((a) => [a.listing.id, a.listing])
    ).values()
  );

  const filtered = applications.filter((a) => {
    if (!a) return false;
    if (
      statusFilter !== 'all' &&
      a.status !== statusFilter &&
      !(statusFilter === 'accepted' && String(a.status) === 'approved')
    )
      return false;
    if (stageFilter !== 'all' && (a.stage || 'submitted') !== stageFilter) return false;
    if (listingFilter !== 'all' && a.listing?.id !== listingFilter) return false;
    return true;
  });

  const pending = applications.filter((a) => a.status === 'pending').length;
  const underReview = applications.filter((a) => a.status === 'under_review').length;
  const accepted = applications.filter(
    (a) => a.status === 'accepted' || (a.status as string) === 'approved'
  ).length;
  const stageStats = {
    screening: applications.filter((a) => (a.stage || 'submitted') === 'screening').length,
    guarantor_pending: applications.filter((a) => (a.stage || 'submitted') === 'guarantor_pending')
      .length,
  };

  function reset() {
    setListingFilter('all');
    setStatusFilter('all');
    setStageFilter('all');
  }
  function scope(status = 'all', stage = 'all') {
    return {
      selected: statusFilter === status && stageFilter === stage && listingFilter === 'all',
      onClick: () => {
        setListingFilter('all');
        setStatusFilter(status);
        setStageFilter(stage);
      },
    };
  }

  return (
    <Workspace
      title={unit ? `Applications for Unit ${unit.unitNumber}` : 'Tenant applications'}
      description={
        unit ? (
          <>
            Approval creates a draft agreement. The tenancy remains pending until signing.{' '}
            <Link
              className="font-semibold text-primary underline"
              href={`${base}/units/${unit.id}?tab=tenants`}
            >
              Back to unit
            </Link>
          </>
        ) : (
          'Review applicants, check screening progress and make a decision.'
        )
      }
      actions={
        <Button variant="outline" asChild>
          <Link href={base + '/portfolio?tab=listings'}>
            <Building2 />
            {copyText('discovery.viewListings')}
          </Link>
        </Button>
      }
    >
      <Summary
        items={[
          { label: 'All applications', value: applications.length, icon: Users, ...scope() },
          { label: 'Pending', value: pending, icon: Clock, tone: 'amber', ...scope('pending') },
          {
            label: 'Under review',
            value: underReview,
            icon: ClipboardList,
            tone: 'blue',
            ...scope('under_review'),
          },
          { label: 'Accepted', value: accepted, icon: CheckCircle, ...scope('accepted') },
          {
            label: 'Screening',
            value: stageStats.screening,
            icon: ShieldCheck,
            tone: 'violet',
            ...scope('all', 'screening'),
          },
          {
            label: 'Awaiting guarantor',
            value: stageStats.guarantor_pending,
            icon: UserCheck,
            tone: 'amber',
            ...scope('all', 'guarantor_pending'),
          },
        ]}
      />
      <Panel
        title={copyText('navigation.applications')}
        count={filtered.length}
        tools={
          <>
            <Filter label="Application status" value={statusFilter} onChange={setStatusFilter}>
              <option value="all">{copyText('common.allStatuses')}</option>
              <option value="pending">{copyText('common.pending')}</option>
              <option value="under_review">{copyText('common.underReview')}</option>
              <option value="accepted">{copyText('common.accepted')}</option>
              <option value="rejected">{copyText('common.rejected')}</option>
              <option value="withdrawn">{copyText('common.withdrawn')}</option>
            </Filter>
            <Filter label="Application stage" value={stageFilter} onChange={setStageFilter}>
              <option value="all">All stages</option>
              <option value="submitted">{copyText('common.submitted')}</option>
              <option value="screening">{copyText('navigation.screening')}</option>
              <option value="guarantor_pending">Awaiting guarantor</option>
              <option value="approved">{copyText('common.approved')}</option>
              <option value="rejected">{copyText('common.rejected')}</option>
            </Filter>
            <Filter label={copyText('common.listing')} value={listingFilter} onChange={setListingFilter}>
              <option value="all">All listings</option>
              {uniqueListings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </Filter>
          </>
        }
      >
        {!filtered.length ? (
          statusFilter !== 'all' || stageFilter !== 'all' || listingFilter !== 'all' ? (
            <NoResults reset={reset} />
          ) : (
            <Empty
              icon={ClipboardList}
              title={copyText('workflow.emptyApplications')}
              description={
                unit
                  ? 'Publish this unit’s listing so prospective tenants can apply.'
                  : 'Publish a unit for rent. When someone applies, you can review their details here.'
              }
            >
              {!unit && (
                <Button asChild>
                  <Link href={base + '/portfolio?tab=units&addUnit=1'}>
                    <Plus />
                    {copyText('common.addUnit')}
                  </Link>
                </Button>
              )}
              <Button variant="outline" asChild>
                <Link href={base + '/portfolio'}>
                  View portfolio
                  <ArrowRight />
                </Link>
              </Button>
            </Empty>
          )
        ) : (
          <table className="em-table">
            <thead>
              <tr>
                <th>{copyText('common.applicant')}</th>
                <th>{copyText('common.listing')}</th>
                <th>{copyText('common.stage')}</th>
                <th>{copyText('common.status')}</th>
                <th>{copyText('common.submitted')}</th>
                <th>{copyText('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((app) => (
                <tr key={app.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={app.tenant.avatarUrl || undefined}
                        name={app.tenant.fullName}
                        size="sm"
                      />
                      <div>
                        {app.tenant.fullName}
                        <small>{app.tenant.email}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Listing">
                    <div>
                      {app.listing.title}
                      <small>{[app.listing.area, app.listing.state].filter(Boolean).join(', ')}</small>
                    </div>
                  </td>
                  <td data-label="Stage">
                    <StatusPill value={app.stage || 'submitted'} />
                  </td>
                  <td data-label="Status">
                    <StatusPill
                      value={app.status}
                      tone={['accepted', 'approved'].includes(app.status) ? 'success' : undefined}
                    />
                  </td>
                  <td data-label="Submitted">
                    {new Date(app.createdAt).toLocaleDateString(regionTag, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  <td data-label="Actions">
                    <Button variant="outline" size="sm" onClick={() => setSelectedApp(app)}>
                      {['pending', 'under_review'].includes(app.status) ? copyText('common.review') : copyText('common.view')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Dialog open={!!selectedApp} onOpenChange={(open) => !open && setSelectedApp(null)}>
        <DialogContent className="max-w-2xl break-words">
          {selectedApp && (
            <>
              <DialogHeader>
                <DialogTitle>Application Review</DialogTitle>
                <DialogDescription>
                  {selectedApp.listing?.title || copyText('common.listing')} ·{' '}
                  {[selectedApp.listing?.area, selectedApp.listing?.state].filter(Boolean).join(', ')}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Avatar
                    src={selectedApp.tenant?.avatarUrl || undefined}
                    name={selectedApp.tenant?.fullName || 'T'}
                    size="md"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-zinc-900 dark:text-white">
                        {selectedApp.tenant?.fullName || copyText('navigation.tenant')}
                      </p>
                      {selectedApp.tenant?.idVerified && (
                        <span className="inline-flex items-center gap-1 text-xs text-primary bg-primary/10 border border-primary/20 rounded-full px-2 py-0.5">
                          <BadgeCheck className="w-3 h-3" /> ID Verified
                        </span>
                      )}
                      {selectedApp.tenant?.ninVerified && (
                        <span className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-300 bg-blue-500/10 border border-blue-500/20 rounded-full px-2 py-0.5">
                          <ShieldCheck className="w-3 h-3" /> NIN Verified
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                      {selectedApp.tenant?.email || ''}
                    </p>
                    {selectedApp.tenant?.phone && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                        {selectedApp.tenant.phone}
                      </p>
                    )}
                  </div>
                </div>

                {(selectedApp.tenant?.employmentStatus ||
                  selectedApp.tenant?.employerName ||
                  selectedApp.tenant?.yearlyIncome) && (
                  <div className="p-3 rounded-lg space-y-1 text-sm border border-zinc-200 dark:border-white/[0.08]">
                    <p className="font-medium mb-2 text-zinc-900 dark:text-white">{copyText('operations.employment')}</p>
                    {selectedApp.tenant?.employmentStatus && (
                      <p className="text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                        {copyText('workspace.statusCaption')}{' '}
                        <span className="font-medium">
                          {String(selectedApp.tenant.employmentStatus).replace('_', ' ')}
                        </span>
                      </p>
                    )}
                    {selectedApp.tenant?.employerName && (
                      <p className="text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                        Employer:{' '}
                        <span className="text-zinc-900 dark:text-white">
                          {selectedApp.tenant.employerName}
                        </span>
                      </p>
                    )}
                    {selectedApp.tenant?.jobTitle && (
                      <p className="text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                        Role:{' '}
                        <span className="text-zinc-900 dark:text-white">
                          {selectedApp.tenant.jobTitle}
                        </span>
                      </p>
                    )}
                    {selectedApp.tenant?.yearlyIncome && (
                      <p className="text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                        Income:{' '}
                        <span className="text-zinc-900 dark:text-white">
                          ₦{Number(selectedApp.tenant.yearlyIncome).toLocaleString()}/yr
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {selectedApp.tenant?.profileBio && (
                  <div>
                    <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{copyText('navigation.about')}</p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 dark:text-zinc-400">
                      {selectedApp.tenant.profileBio}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-medium text-zinc-900 dark:text-white">{copyText('navigation.screening')}</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.keys(selectedApp.screeningStatus || {}).length === 0 && (
                      <span className="text-xs text-zinc-600 dark:text-zinc-400">
                        No screening checks yet.
                      </span>
                    )}
                    {Object.entries(selectedApp.screeningStatus || {}).map(([key, value]) => (
                      <div
                        key={key}
                        className="flex items-center gap-2 border border-zinc-200 dark:border-white/[0.08] rounded-full px-2 py-1 text-xs"
                      >
                        <span className="capitalize text-zinc-900 dark:text-white">
                          {key.replace('_', ' ')}
                        </span>
                        {screeningPill(value)}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-zinc-900 dark:text-white">{copyText('navigation.documents')}</p>
                  {(selectedApp.applicantDocuments || []).length === 0 && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">No documents uploaded.</p>
                  )}
                  {(selectedApp.applicantDocuments || []).map((doc, idx) => (
                    <a
                      key={idx}
                      href={String(doc.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 text-sm underline text-zinc-900 dark:text-white"
                    >
                      <FileText className="w-4 h-4" /> {String(doc.name || doc.type || 'Document')}
                    </a>
                  ))}
                </div>
              </div>
              <DialogFooter className="mt-5">
                <Button asChild>
                  <Link href={`${base}/applications/${selectedApp.id}`}>
                    Open full review
                    <ArrowRight />
                  </Link>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Workspace>
  );
}
