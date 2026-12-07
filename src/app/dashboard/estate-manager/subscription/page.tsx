'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import {
  dateLabel,
  Fact,
  LoadState,
  request,
  ROOT,
  Section,
  SettingsPage,
  Status,
} from '@/components/estate-settings/shared';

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
  new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(
    value
  );
const limit = (value: number) => (value === -1 ? 'Unlimited' : String(value));

export default function SubscriptionPage() {
  const { organization } = useActiveOrganization();
  const query = useQuery({
    queryKey: ['estate-settings', 'subscription', organization?.id],
    queryFn: () =>
      request<SubscriptionData>(
        `/api/dashboard/estate-manager/subscription${organization ? `?orgId=${organization.id}` : ''}`
      ),
  });
  const data = query.data;
  return (
    <SettingsPage
      title="Subscription"
      description="Review your organization’s plan, usage, and recorded subscription payments."
      action={
        <Button asChild variant="outline">
          <Link href="/contact-us">Manage plan with support</Link>
        </Button>
      }
    >
      <LoadState loading={query.isPending} error={query.error} retry={query.refetch} />
      {data?.noOrg && (
        <Section title="No organization linked">
          <p className="text-sm text-muted-foreground">
            Create an organization to access its plan and billing information.
          </p>
          <Button asChild className="mt-4">
            <Link href={`${ROOT}/organizations/new`}>Create organization</Link>
          </Button>
        </Section>
      )}
      {data?.org && (
        <>
          <Section title="Current plan" description={data.org.name}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-2xl font-semibold">
                {data.planDetails?.name || data.org.planTier}
              </p>
              <Status value={data.subscription?.status || 'No subscription recorded'} />
            </div>
            <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <Fact
                label="Subscription amount"
                value={data.subscription ? money(data.subscription.amount) : 'No billing record'}
              />
              <Fact
                label="Current period ends"
                value={dateLabel(data.subscription?.currentPeriodEnd)}
              />
              <Fact
                label="Next billing date"
                value={dateLabel(data.subscription?.nextBillingDate)}
              />
              <Fact label="Billing email" value={data.org.billingEmail} />
            </dl>
            <div className="mt-6 grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
              {[
                { label: 'Units', used: data.unitCount, max: data.org.maxUnits },
                { label: 'Team members', used: data.teamMemberCount, max: data.org.maxSeats },
              ].map((usage) => (
                <div key={usage.label}>
                  <div className="mb-2 flex justify-between text-sm">
                    <span>{usage.label}</span>
                    <span>
                      {usage.used} / {limit(usage.max)}
                    </span>
                  </div>
                  {usage.max > 0 && (
                    <progress
                      className="h-1.5 w-full accent-primary"
                      aria-label={`${usage.label} usage`}
                      value={usage.used}
                      max={usage.max}
                    />
                  )}
                </div>
              ))}
            </div>
            <Link
              href={`${ROOT}/organizations`}
              className="mt-5 inline-block text-sm font-medium text-primary underline"
            >
              Update billing contact
            </Link>
          </Section>
          <Section
            title="Available plans"
            description="Compare current plan features. Contact support to request a plan change or cancellation."
          >
            <div className="grid gap-6 md:grid-cols-3">
              {data.availablePlans.map((plan) => (
                <div key={plan.id} className="border-t-2 border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{plan.name}</h3>
                    {(data.org.planTier === 'growth' ? 'professional' : data.org.planTier) ===
                      plan.id && (
                      <span className="text-xs font-medium text-primary">Current plan</span>
                    )}
                  </div>
                  <p className="mt-3 text-xl font-semibold">
                    {money(plan.price)}
                    <span className="text-xs font-normal text-muted-foreground"> / month</span>
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {limit(plan.maxUnits)} units · {limit(plan.maxTeamMembers)} team members
                  </p>
                  <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                    {plan.features.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>
          <Section
            title="Billing history and receipts"
            description="Recorded subscription payments made by your account. These may cover more than one organization."
          >
            {data.billingHistory.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Subscription payment history</caption>
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th scope="col" className="py-3 pr-4">
                        Date / reference
                      </th>
                      <th scope="col" className="py-3 pr-4">
                        Amount
                      </th>
                      <th scope="col" className="py-3 pr-4">
                        Status
                      </th>
                      <th scope="col" className="py-3">
                        Receipt
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.billingHistory.map((item) => (
                      <tr key={item.id} className="border-b border-border last:border-0">
                        <td className="py-4 pr-4">
                          <p>{dateLabel(item.date)}</p>
                          <p className="mt-1 max-w-52 break-all text-xs text-muted-foreground">
                            {item.reference}
                          </p>
                        </td>
                        <td className="whitespace-nowrap py-4 pr-4">
                          {money(item.amount, item.currency || 'NGN')}
                        </td>
                        <td className="py-4 pr-4">
                          <Status value={item.status} />
                        </td>
                        <td className="py-4">
                          <Link
                            className="text-primary underline"
                            href={`${ROOT}/payments/${item.id}/receipt`}
                          >
                            View receipt
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No settled subscription payments were found for your account.
              </p>
            )}
            <p className="mt-5 text-xs leading-5 text-muted-foreground">
              Subscription invoice downloads are not available here. Contact support for a billing
              invoice or changes to your payment arrangement.
            </p>
          </Section>
        </>
      )}
    </SettingsPage>
  );
}
