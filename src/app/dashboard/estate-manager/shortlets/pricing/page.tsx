import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { getShortletWorkspaceData } from '@/lib/shortlet-management';
import { ShortletPageShell } from '@/components/shortlets/ShortletPageShell';
import { ShortletPricingClient } from '@/components/shortlets/ShortletOperationalClients';

export const dynamic = 'force-dynamic';

export default async function ShortletPricingPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'estate_manager' && user.role !== 'admin') redirect(getRoleRedirectPath(user.role));
  const data = await getShortletWorkspaceData(user.id);
  return <ShortletPageShell title={copyText('sections.pricingAndPolicies')} description="Review nightly rates, booking models, minimum stays and the pricing rules connected to each shortlet listing." ><ShortletPricingClient listings={data.listings} rules={data.pricingRules} /></ShortletPageShell>;
}

