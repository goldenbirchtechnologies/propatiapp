import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from './render-localized';
import { loadCatalog } from '@/i18n/catalog';
import Admin from '@/app/dashboard/admin/AdminDashboardClient';
import Tenant from '@/app/dashboard/tenant/TenantDashboard';
import Landlord from '@/app/dashboard/landlord/LandlordDashboardClient';
import Agent from '@/app/dashboard/agent/AgentDashboardClient';
import Estate from '@/app/dashboard/estate-manager/EstateCommandClient';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Exercise the overview bodies without mounting authenticated navigation or contacting providers.
vi.mock('@/components/layout/DashboardShell', () => ({DashboardShell: ({children}: {children: ReactNode}) => <>{children}</>}));
vi.mock('@/contexts/ActiveOrganizationContext', () => ({
  useActiveOrganization: () => ({organization: null, organizations: [], loading: false}),
  useActiveOrganizationId: () => ({orgId: null}),
}));
vi.mock('@/hooks/useEstateCommand', () => ({useEstateCommand: () => ({data:null, isLoading:false})}));
vi.mock('@/i18n/actions', () => ({saveLanguage: vi.fn()}));

const now = new Date('2026-12-15T10:00:00Z');
const today = now.toISOString();
const name = 'Adé-77';

describe.each(['en','yo','ha','ig'] as const)('Dashboard overviews in %s', locale => {
  it('renders tenant navigation when finance data is unavailable', async () => {
    const {dashboard}=await loadCatalog(locale);
    const markup=renderToStaticMarkup(<Tenant data={{displayName:name,now,lease:null,finance:undefined,
      saved:0,applications:0,reservations:0,requests:0,tickets:[]}}/>,locale);
    expect(markup).toContain(name);
    expect(markup).toContain(dashboard.browseListings);
    expect(markup).toContain('/dashboard/tenant/search');
  });
  it('renders an empty landlord portfolio', async () => {
    const {dashboard}=await loadCatalog(locale);
    const months=Array.from({length:12},(_,i)=>({label:String(i+1),value:0}));
    const markup=renderToStaticMarkup(<Landlord name={name} today={today} assets={[]} applications={0}
      maintenance={0} pending={0} months={months} tickets={[]} tenancies={[]}/>,locale);
    expect(markup).toContain(name);
    expect(markup).toContain(dashboard.welcomeBack);
  });
  it('shows the agent approval state', async () => {
    const {overview}=await loadCatalog(locale);
    const markup=renderToStaticMarkup(<Agent userName={name} agentTier="basic" agentApproved={false}
      agentAreas={[]} managedProperties={0} properties={[]} totalUnits={0} occupiedUnits={0} vacantUnits={0}
      occupancyRate={0} activeDeals={0} pendingCommissionAmount={0} pendingCommissionCount={0}
      monthEarnings={0} previousMonthEarnings={0} pipelineSegments={[]} recentDeals={[]} totalDeals={0}
      schedule={[]} enquiryCount={0} clientCount={0} pendingInvites={0} activeMarketingListings={0}
      newLeads={0} upcomingViewings={0} today={today}/>,locale);
    expect(markup).toContain(overview.approvalPending);
    expect(markup).toContain(name);
  });
  it('offers an estate manager without an organization the setup action', async () => {
    const {estateOverview}=await loadCatalog(locale);
    const client=new QueryClient();
    const markup=renderToStaticMarkup(<QueryClientProvider client={client}><Estate userName={name}/></QueryClientProvider>,locale);
    expect(markup).toContain(estateOverview.noOrganizationYet);
    client.clear();
  });
  it('renders admin verification and revenue headings', async () => {
    const {overview}=await loadCatalog(locale);
    const markup=renderToStaticMarkup(<Admin userName={name}/>,locale);
    expect(markup).toContain(overview.verificationQueue);
    expect(markup).toContain(overview.platformRevenue);
  });
});
