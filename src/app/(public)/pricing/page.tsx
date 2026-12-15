import type { Metadata } from 'next';
import Pricing from './Pricing';

export const metadata: Metadata = {
  title: 'Plans and pricing',
  description:
    'Compare free and paid plans for Nigerian landlords, agents, estate managers and tenants. Check listing limits and estimate collection fees.',
  alternates: { canonical: '/pricing' },
};

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; cadence?: string }>;
}) {
  const { role, cadence } = await searchParams;
  return (
    <Pricing
      initialRole={role}
      initialAnnual={cadence === 'annual'}
      vatEnabled={process.env.BILLING_VAT_ENABLED === 'true'}
    />
  );
}
