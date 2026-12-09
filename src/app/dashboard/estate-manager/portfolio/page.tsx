import { DashboardShell } from '@/components/layout/DashboardShell';
import { ESTATE_MANAGER_NAVIGATION } from '@/lib/navigation';
import { PortfolioWorkspace } from '@/components/estate-portfolio/PortfolioWorkspace';
import type { PortfolioTab } from '@/components/estate-portfolio/types';

const VALID_TABS: PortfolioTab[] = ['portfolio', 'buildings', 'units', 'listings'];

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; buildingId?: string; addUnit?: string }>;
}) {
  const params = await searchParams;
  const initialTab = VALID_TABS.includes(params.tab as PortfolioTab)
    ? (params.tab as PortfolioTab)
    : 'portfolio';

  return (
    <DashboardShell navigation={ESTATE_MANAGER_NAVIGATION} userRole="estate_manager" userName="Manager">
      <PortfolioWorkspace initialTab={initialTab} initialBuildingId={params.buildingId} openUnitComposer={params.addUnit === '1'} />
    </DashboardShell>
  );
}
