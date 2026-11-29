'use client';

import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

type ApprovalListing = { id: string; title: string; status: string; approvalStatus: string; rejectionReason: string | null; agent: { fullName: string }; sourceListing: { title: string; address: string } };

export default function MarketingApprovalPanel({ initialListings }: { initialListings: ApprovalListing[] }) {
  const [listings, setListings] = useState(initialListings);
  const [busyId, setBusyId] = useState<string | null>(null);

  const decide = async (id: string, action: 'approve' | 'reject') => {
    const reason = action === 'reject' ? window.prompt('Why is this listing being rejected?') : undefined;
    if (action === 'reject' && !reason) return;
    setBusyId(id);
    try {
      const response = await fetch(`/api/dashboard/landlord/marketing-listings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, reason }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update listing');
      setListings((current) => current.map((listing) => listing.id === id ? result.data : listing));
      toast({ title: action === 'approve' ? 'Listing approved' : 'Listing rejected', description: action === 'approve' ? 'The agent advert is now published.' : 'The agent can revise and resubmit it.' });
    } catch (error) {
      toast({ title: 'Could not update listing', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally { setBusyId(null); }
  };

  if (listings.length === 0) return <section className="rounded-2xl border border-dashed border-zinc-300 p-5 dark:border-zinc-700"><h3 className="font-semibold text-zinc-900 dark:text-white">Marketing approvals</h3><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Agent marketing listings awaiting review will appear here.</p></section>;
  return <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><div><h3 className="font-semibold text-zinc-900 dark:text-white">Marketing approvals</h3><p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Review adverts created from your owned properties.</p></div><div className="mt-4 space-y-3">{listings.map((listing) => <article key={listing.id} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"><div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-medium text-zinc-900 dark:text-white">{listing.title}</h4><p className="mt-1 text-xs text-zinc-500">Source: {listing.sourceListing.title} · {listing.sourceListing.address}</p><p className="mt-1 text-xs text-zinc-500">Created by {listing.agent.fullName}</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium capitalize text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">{listing.approvalStatus.replace('_', ' ')}</span></div>{listing.approvalStatus === 'pending' && <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => decide(listing.id, 'approve')} disabled={busyId === listing.id} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{busyId === listing.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Approve</button><button type="button" onClick={() => decide(listing.id, 'reject')} disabled={busyId === listing.id} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-500/30 dark:text-red-400"><X className="h-4 w-4" />Reject</button></div>}{listing.rejectionReason && <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">{listing.rejectionReason}</p>}</article>)}</div></section>;
}
