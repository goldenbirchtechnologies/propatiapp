'use client';

import { useTranslations, useLocale } from 'next-intl';
import { AgentSummary, AgentStatCard, AgentPageHeader, AgentCard, AgentEmptyState } from '../_lib/agent-ui';
import Link from 'next/link';
import { PropertyArt } from '@/components/agent/workspace/property-art';
import { ArrowRight, Plus, CheckCircle2, Eye, Megaphone, Users } from 'lucide-react';

type AnalyticsData = {
  listings: { id: string; title: string; status: string; approvalStatus: string; updatedAt: string }[];
  leads: { id: string; stage: string; source: string; createdAt: string }[];
  viewings: { id: string; status: string; startAt: string }[];
  agreements: number;
  leadsThisMonth: number;
  completedViewings: number;
};

export default function AgentAnalyticsClient({ data }: { data: AnalyticsData }) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const activeListings = data.listings.filter(
    (listing) => listing.status === 'published' || listing.status === 'active'
  ).length;
  const qualifiedLeads = data.leads.filter((lead) =>
    ['qualified', 'viewing_scheduled', 'offer', 'converted'].includes(lead.stage)
  ).length;
  const conversion = data.leads.length ? Math.round((qualifiedLeads / data.leads.length) * 100) : 0;
  const sources = new Map<string, number>();
  for (const lead of data.leads) {
    const source = lead.source || 'Other';
    sources.set(source, (sources.get(source) ?? 0) + 1);
  }
  const signals = [
    ['Total leads', data.leads.length],
    ['Qualified or progressing', qualifiedLeads],
    ['Scheduled viewings', data.viewings.filter((v) => v.status === 'scheduled').length],
    ['Agreements', data.agreements],
  ] as const;
  return (
    <div className="space-y-5">
      <AgentPageHeader
        title={copyText('navigation.listingAnalytics')}
        description="Enquiries and viewing activity for your assigned listings."
        actions={
          <Link className="btn btn-primary" href="/dashboard/agent/listings/new">
            <Plus size={16} />
            {copyText('common.createListing')}
          </Link>
        }
      />
      <AgentSummary>
        <AgentStatCard label={copyText('common.activeListings')} icon={<Megaphone />} value={activeListings} />
        <AgentStatCard label="Leads this month" icon={<Users />} value={data.leadsThisMonth} />
        <AgentStatCard label="Completed viewings" icon={<Eye />} value={data.completedViewings} />
        <AgentStatCard
          label="Lead qualification"
          icon={<CheckCircle2 />}
          value={data.leads.length ? conversion + '%' : '—'}
        />
      </AgentSummary>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(17rem,1fr)]">
        <AgentCard>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold">Listing activity</h2>
            <Link
              href="/dashboard/agent/listings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
            >
              All listings <ArrowRight size={14} />
            </Link>
          </div>
          {data.listings.length === 0 ? (
            <AgentEmptyState
              icon={<Megaphone />}
              title="No listing activity yet"
              description="Your adverts will appear here with their review status and most recent update."
            />
          ) : (
            <ul className="divide-y divide-border">
              {data.listings.slice(0, 8).map((listing) => (
                <li key={listing.id} className="flex items-center gap-3 px-5 py-4">
                  <PropertyArt
                    name={listing.title}
                    src={null}
                    className="block h-10 w-10 shrink-0 overflow-hidden rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{listing.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {copyText('common.updated')} {new Date(listing.updatedAt).toLocaleDateString(regionTag)}
                    </p>
                  </div>
                  <span className="rounded-md bg-muted px-2 py-1 text-xs capitalize">
                    {listing.approvalStatus.replaceAll('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AgentCard>
        <div className="space-y-5">
          <AgentCard className="p-5">
            <h2 className="mb-3 text-base font-semibold">Pipeline activity</h2>
            <dl className="divide-y divide-border">
              {signals.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-3 last:pb-0">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-base font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </AgentCard>
          {sources.size > 0 && (
            <AgentCard className="space-y-4 p-5">
              <h2 className="text-base font-semibold">Lead sources</h2>
              {Array.from(sources)
                .sort((a, b) => b[1] - a[1])
                .map(([source, count]) => (
                  <div key={source}>
                    <div className="mb-2 flex justify-between text-[13px]">
                      <span className="capitalize">{source.replaceAll('_', ' ')}</span>
                      <span>{count}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: (count / data.leads.length) * 100 + '%' }}
                      />
                    </div>
                  </div>
                ))}
            </AgentCard>
          )}
        </div>
      </div>
    </div>
  );
}
