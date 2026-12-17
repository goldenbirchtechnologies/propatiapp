'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, FileText, ArrowUpRight } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Facts, s, Status } from '../_portfolio/Workspace';
import { date, label, root, money } from '../_portfolio/model';
import { d } from '../_people/Directory';

type ApplicationStatus = 'pending' | 'under_review' | 'accepted' | 'rejected' | 'withdrawn';
interface GuarantorData {
  name?: string;
  relationship?: string;
  occupation?: string;
  phone?: string;
  email?: string;
  address?: string;
  verified?: boolean;
}

export interface Application {
  id: string;
  status: ApplicationStatus;
  stage?: string;
  message: string | null;
  moveInDate: string | null;
  occupants: number | null;
  monthlyBudget: string | null;
  landlordNotes: string | null;
  rejectionReason: string | null;
  requestedInfoAt: string | null;
  requestedInfo?: Record<string, unknown> | null;
  requestedInfoDueAt?: string | null;
  createdAt: string | Date;
  reviewedAt: string | Date | null;
  listing: {
    id: string;
    title: string;
    propertyId?: string | null;
    address?: string;
    amenities?: string[];
    propertyType?: string | null;
    listingType?: string | null;
    area: string;
    state: string;
    price: string;
    pricePeriod: string | null;
    images: { url: string }[];
  };
  tenant: {
    verifiedTenant?: boolean;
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

export const statuses: Record<ApplicationStatus, string> = {
  pending: 'Pending',
  under_review: 'Under review',
  accepted: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};
export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <Status
      value={
        status === 'accepted' ? 'approved' : status === 'under_review' ? 'in_progress' : status
      }
      text={statuses[status]}
    />
  );
}
export function Background({ app }: { app: Application }) {
  const t = app.tenant;
  return (
    <>
      {t.profileBio && <p className={d.note}>{t.profileBio}</p>}
      <Facts
        items={[
          ['Move-in date', app.moveInDate ? date(app.moveInDate) : 'Not specified'],
          ['Occupants', app.occupants == null ? 'Not specified' : String(app.occupants)],
          ['Monthly budget', app.monthlyBudget ? money(Number(app.monthlyBudget)) : 'Not specified'],
          ['Email', t.email],
          ['Phone', t.phone],
          ['Employment', t.employmentStatus && label(t.employmentStatus)],
          ['Employer', t.employerName],
          ['Job title', t.jobTitle],
          ['Annual income', money(t.yearlyIncome ? Number(t.yearlyIncome) : null)],
        ]}
      />
    </>
  );
}

export function Documents({ app }: { app: Application }) {
  const copyText = useTranslations();

  const files = app.applicantDocuments.filter(
    (doc) => doc && /^https?:\/\//i.test(String(doc.url))
  );
  return (
    <>
      <Facts
        items={[
          [
            'Identity',
            <Status key="id" value={app.tenant.idVerified ? 'verified' : 'not_verified'} />,
          ],
          [
            'NIN',
            <Status key="nin" value={app.tenant.ninVerified ? 'verified' : 'not_verified'} />,
          ],
          ...Object.entries(app.screeningStatus).map(([key, value]): [string, string] => [
            label(key) + ' check',
            label(String(value)),
          ]),
        ]}
      />
      <div className={s.row}>
        <FileText size={16} />
        <strong>{copyText('navigation.documents')}</strong>
      </div>
      {!files.length && <small>No documents attached.</small>}
      {files.map((doc, i) => (
        <a key={i} href={String(doc.url)} className={s.row} rel="noreferrer" target="_blank">
          {String(doc.name || doc.type || 'Document')}
          <ArrowUpRight size={16} />
        </a>
      ))}
    </>
  );
}
export function Guarantor({ app }: { app: Application }) {
  const entries = Object.entries(app.guarantorData);
  return entries.length ? (
    <Facts
      items={entries.map(([key, value]) => [
        label(key),
        typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value),
      ])}
    />
  ) : (
    <p className={s.copy}>No guarantor details supplied.</p>
  );
}

type Action = 'approve' | 'reject' | 'review' | 'request_info';
export function Decision({
  app,
  onDone,
}: {
  app: Application;
  onDone?: (app: Application) => void;
}) {
  const copyText = useTranslations();

  const [notes, setNotes] = useState(app.landlordNotes ?? '');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState<'approve' | 'reject' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const [saved, setSaved] = useState<Application | null>(null);
  const current = saved ?? app;
  const actionable = ['pending', 'under_review'].includes(current.status);
  async function submit(action: Action) {
    setBusy(true);
    setError('');
    try {
      const patch =
        action === 'approve'
          ? { action }
          : action === 'reject'
            ? { action, status: 'rejected', rejectionReason: reason.trim() || undefined }
            : action === 'review'
              ? { status: 'under_review' }
              : { requestedInfoAt: new Date().toISOString() };
      const response = await fetch('/api/applications/' + app.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...patch, landlordNotes: notes.trim() || null }),
      });
      const result = await response.json();
      if (!response.ok || !result.data)
        throw new Error(result.error || 'Could not update application.');
      const updated = {
        ...app,
        status: result.data.status,
        stage: result.data.stage,
        landlordNotes: result.data.landlordNotes,
        rejectionReason: result.data.rejectionReason,
        requestedInfoAt: result.data.requestedInfoAt,
        reviewedAt: result.data.reviewedAt,
      };
      setSaved(updated);
      setConfirm(null);
      onDone?.(updated);
      router.refresh();
      toast({
        title: {
          approve: 'Application approved and agreement drafted.',
          reject: 'Application rejected.',
          request_info: 'Information request recorded.',
          review: 'Marked under review.',
        }[action],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={d.form}>
      {current.requestedInfoAt && (
        <small>Information requested on {date(current.requestedInfoAt)}</small>
      )}
      {!actionable ? (
        <>
          <div className={s.inline}>
            <ApplicationStatusBadge status={current.status} />
            {current.reviewedAt && date(new Date(current.reviewedAt).toISOString())}
          </div>
          {current.rejectionReason && <p>{current.rejectionReason}</p>}
          {current.landlordNotes && <p className={d.note}>{current.landlordNotes}</p>}
          {current.status === 'accepted' && (
            <Link className={s.link} href={root + '/agreements'}>
              {copyText('common.viewAgreements')} <ArrowUpRight size={15} />
            </Link>
          )}
        </>
      ) : (
        <>
          <label>
            Landlord notes
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add context for this decision"
            />
          </label>
          {confirm ? (
            <>
              <p className={d.note}>
                {confirm === 'approve'
                  ? 'Approve this application and create a draft agreement?'
                  : 'Reject this application? This will close the review.'}
              </p>
              {confirm === 'reject' && (
                <label>
                  Rejection reason (optional)
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
              )}
              <div className={s.actions}>
                <button
                  className={s.btn}
                  disabled={busy}
                  onClick={() => {
                    setConfirm(null);
                    setError('');
                  }}
                >
                  {copyText('common.back')}
                </button>
                <button
                  className={confirm === 'approve' ? s.primary : s.remove}
                  disabled={busy}
                  onClick={() => submit(confirm)}
                >
                  {busy
                    ? copyText('common.saving')
                    : confirm === 'approve'
                      ? 'Confirm approval'
                      : 'Confirm rejection'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className={s.actions}>
                <button disabled={busy} className={s.btn} onClick={() => submit('review')}>
                  {current.status === 'pending' ? 'Mark under review' : 'Save notes'}
                </button>
                <button disabled={busy} className={s.btn} onClick={() => submit('request_info')}>
                  Request information
                </button>
              </div>
              <div className={d.end}>
                <button className={s.danger} disabled={busy} onClick={() => setConfirm('reject')}>
                  {copyText('common.reject')}
                </button>
                <button className={s.primary} disabled={busy} onClick={() => setConfirm('approve')}>
                  <Check size={16} />
                  {copyText('common.approve')}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {error && (
        <p className={d.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
