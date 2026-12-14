import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';

export default function TenantLoading() {
  return (
    <TenantRailShell userRole="tenant" navigation={TENANT_NAVIGATION} hideOnboardingOverlay>
      <div role="status" className="space-y-5 motion-safe:animate-pulse">
        <span className="sr-only">Loading tenant dashboard</span>
        <div className="h-8 w-48 rounded-lg bg-muted" />
        <div className="h-4 w-2/3 rounded-lg bg-muted" />
        <div className="h-40 rounded-2xl border border-border bg-card" />
        <div className="h-64 rounded-2xl border border-border bg-card" />
      </div>
    </TenantRailShell>
  );
}
