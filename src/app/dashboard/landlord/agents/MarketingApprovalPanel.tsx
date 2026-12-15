'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Megaphone } from 'lucide-react';
import { Panel, Status, s } from '../_portfolio/Workspace';
import { Sheet, d } from '../_people/Directory';
import { toast } from '@/hooks/use-toast';

type ApprovalListing = {
  id: string;
  title: string;
  status: string;
  approvalStatus: string;
  rejectionReason: string | null;
  agent: { fullName: string };
  sourceListing: { title: string; address: string };
};

export default function MarketingApprovalPanel({
  initialListings,
}: {
  initialListings: ApprovalListing[];
}) {
  const copyText = useTranslations();

  const [listings, setListings] = useState(initialListings);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejecting, setRejecting] = useState<ApprovalListing | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const decide = async (id: string, action: 'approve' | 'reject') => {
    setError('');
    setBusyId(id);
    try {
      const response = await fetch(`/api/dashboard/landlord/marketing-listings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: action === 'reject' ? reason.trim() : undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update listing');
      setListings((current) =>
        current.map((listing) => (listing.id === id ? { ...listing, ...result.data } : listing))
      );
      setRejecting(null);
      toast({
        title: action === 'approve' ? 'Listing approved' : 'Listing rejected',
        description:
          action === 'approve'
            ? 'The agent advert is now published.'
            : 'The agent can revise and resubmit it.',
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Try again.');
      toast({
        title: 'Could not update listing',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pending = listings.filter((l) => l.approvalStatus === 'pending').length;
  return (
    <Panel
      title="Marketing approvals"
      icon={Megaphone}
      action={pending > 0 && <Status value="pending" text={pending + ' pending'} />}
    >
      {!listings.length && (
        <p className={s.copy}>
          When agents submit listings for review, you can approve or return them here.
        </p>
      )}
      {listings.map((l) => (
        <article className={s.row} key={l.id}>
          <div className={s.grow}>
            <strong>{l.title}</strong>
            <small>
              {l.agent.fullName} · {l.sourceListing.title} · {l.sourceListing.address}
            </small>
            {l.rejectionReason && <small>{l.rejectionReason}</small>}
          </div>
          {l.approvalStatus === 'pending' ? (
            <div className={s.actions}>
              <button
                className={s.btn}
                disabled={!!busyId}
                onClick={() => {
                  setReason('');
                  setError('');
                  setRejecting(l);
                }}
              >
                {copyText('common.reject')}
              </button>
              <button
                className={s.primary}
                disabled={!!busyId}
                onClick={() => decide(l.id, 'approve')}
              >
                {copyText('common.approve')}
              </button>
            </div>
          ) : (
            <Status value={l.approvalStatus} />
          )}
        </article>
      ))}
      {rejecting && (
        <Sheet
          title="Reject listing"
          description={rejecting.title}
          onClose={() => setRejecting(null)}
          busy={!!busyId}
        >
          <form
            className={d.form}
            onSubmit={(e) => {
              e.preventDefault();
              void decide(rejecting.id, 'reject');
            }}
          >
            <label>
              What should the agent change?
              <textarea
                required
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className={d.error}>
                {error}
              </p>
            )}
            <div className={d.end}>
              <button disabled={!reason.trim() || !!busyId} className={s.remove}>
                Reject listing
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </Panel>
  );
}
