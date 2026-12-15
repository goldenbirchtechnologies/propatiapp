'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, ReceiptText, Headphones, Building2, Users } from 'lucide-react';
import { WorkspaceHeading } from '../EstateWorkspace';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { dateLabel, Fact, LoadState, request, ROOT, Status } from '@/components/estate-settings/shared';

interface Plan {
  id: string;
  name: string;
  price: number;
  maxUnits: number;
  maxTeamMembers: number;
  features: string[];
}
interface Billing {
  id: string;
  date: string;
  amount: number;
  currency: string;
  reference: string;
  description: string | null;
  status: string;
}
interface SubscriptionData {
  noOrg: boolean;
  org: {
    name: string;
    planTier: string;
    maxUnits: number;
    maxSeats: number;
    billingEmail: string | null;
  };
  subscription: {
    status: string;
    amount: number;
    currentPeriodEnd: string;
    nextBillingDate: string;
  } | null;
  planDetails: Plan | null;
  unitCount: number;
  teamMemberCount: number;
  availablePlans: Plan[];
  billingHistory: Billing[];
}
const money = (value: number, currency = 'NGN') =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
const limit = (value: number) => (value === -1 ? 'Unlimited' : String(value));

export default function SubscriptionPage() {
  const copyText = useTranslations();

  const { organization } = useActiveOrganization();
  const query = useQuery({
    queryKey: ['estate-settings', 'subscription', organization?.id],
    queryFn: () =>
      request<SubscriptionData>(
        `/api/dashboard/estate-manager/subscription${organization ? `?orgId=${organization.id}` : ''}`
      ),
  });
  const data = query.data;
  const activeTier = data?.org?.planTier === 'growth' ? 'professional' : data?.org?.planTier;
  return (
    <div className="em-work">
      <WorkspaceHeading
        title={copyText('sections.subscription')}
        description="Check plan limits, compare options and find your receipts."
      >
        <Link className="ew-button ew-primary" href="/contact-us">
          <Headphones size={17} /> Manage plan with support
        </Link>
      </WorkspaceHeading>
      <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />
      {data?.noOrg && (
        <section className="ew-panel ew-pad space-y-4">
          <h2>No organization linked</h2>
          <p>Create an organization to access its plan and billing information.</p>
          <Link className="ew-button ew-primary" href={`${ROOT}/organizations/new`}>
            {copyText('workspace.createOrganization')}
          </Link>
        </section>
      )}
      {data?.org && (
        <>
          <section className="ew-panel ew-plan">
            <div className="ew-pad ew-featured">
              <p>{copyText('operations.currentPlan')}</p>
              <h2>{data.planDetails?.name || data.org.planTier}</h2>
              <p>{data.org.name}</p>
              <Status value={data.subscription?.status || 'No subscription recorded'} />
            </div>
            <div className="ew-pad">
              <div className="ew-usage">
                {[
                  { label: 'Units', icon: Building2, used: data.unitCount, max: data.org.maxUnits },
                  {
                    label: 'Team members',
                    icon: Users,
                    used: data.teamMemberCount,
                    max: data.org.maxSeats,
                  },
                ].map(({ label, icon: Icon, used, max }) => (
                  <div key={label}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Icon size={16} />
                      {label}
                      <span className="ml-auto">
                        <strong>{used}</strong> / {limit(max)}
                      </span>
                    </div>
                    {max > 0 && <progress aria-label={`${label} usage`} value={used} max={max} />}
                  </div>
                ))}
              </div>
              <dl className="ew-billing">
                <Fact
                  label="Subscription amount"
                  value={data.subscription ? money(data.subscription.amount) : 'No billing record'}
                />
                <Fact label="Current period ends" value={dateLabel(data.subscription?.currentPeriodEnd)} />
                <Fact label="Next billing date" value={dateLabel(data.subscription?.nextBillingDate)} />
                <Fact label="Billing email" value={data.org.billingEmail} />
              </dl>
              <Link href={`${ROOT}/organizations`} className="ew-link">
                Update billing contact <ArrowUpRight size={15} />
              </Link>
            </div>
          </section>

          {data.availablePlans.length > 0 && (
            <section>
              <h2>Compare plans</h2>
              <p className="mt-1 text-muted-foreground">Contact support to change or cancel your plan.</p>
              <div className="ew-plans">
                {data.availablePlans.map((plan) => (
                  <article className="ew-panel ew-pad" key={plan.id} data-current={activeTier === plan.id}>
                    <header>
                      <h3>{plan.name}</h3>
                      {activeTier === plan.id && (
                        <span className="ew-tag">{copyText('operations.currentPlan')}</span>
                      )}
                    </header>
                    <p>
                      <strong>{money(plan.price)}</strong> / month
                    </p>
                    <ul>
                      {plan.features.map((feature) => (
                        <li key={feature}>
                          <Check size={16} aria-hidden />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="ew-panel">
            <header className="ew-section-head">
              <div>
                <h2>Billing history and receipts</h2>
                <p>Settled payments from your account may cover multiple organizations.</p>
              </div>
              <Link className="ew-link" href="/contact-us">
                Request an invoice <ArrowUpRight size={15} />
              </Link>
            </header>
            {data.billingHistory.length ? (
              <div className="overflow-x-auto">
                <table className="ew-table w-full text-left text-sm">
                  <caption className="sr-only">Subscription payment history</caption>
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th scope="col" className="py-3 pr-4">
                        {copyText('operations.dateReference')}
                      </th>
                      <th scope="col" className="py-3 pr-4">
                        {copyText('common.amount')}
                      </th>
                      <th scope="col" className="py-3 pr-4">
                        {copyText('common.status')}
                      </th>
                      <th scope="col" className="py-3">
                        {copyText('workspace.receipt')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.billingHistory.map((item) => (
                      <tr key={item.id} className="border-b border-border last:border-0">
                        <td data-label={copyText('operations.dateReference')} className="py-4 pr-4">
                          <p>{dateLabel(item.date)}</p>
                          <p className="mt-1 max-w-52 break-all text-xs text-muted-foreground">
                            {item.reference}
                          </p>
                        </td>
                        <td data-label={copyText('common.amount')} className="whitespace-nowrap py-4 pr-4">
                          {money(item.amount, item.currency || 'NGN')}
                        </td>
                        <td data-label={copyText('common.status')} className="py-4 pr-4">
                          <Status value={item.status} />
                        </td>
                        <td data-label={copyText('workspace.receipt')} className="py-4">
                          <Link
                            className="text-primary underline"
                            href={`${ROOT}/payments/${item.id}/receipt`}
                          >
                            {copyText('workflow.receipt')}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="ew-pad flex items-center gap-3 text-muted-foreground">
                <ReceiptText size={19} /> No settled subscription payments yet.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
