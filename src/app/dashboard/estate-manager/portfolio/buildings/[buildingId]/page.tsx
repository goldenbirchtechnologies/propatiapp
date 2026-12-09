'use client';

import { useParams } from 'next/navigation';
import { useActiveOrganizationId } from '@/contexts/ActiveOrganizationContext';
import { NoOrgState } from '@/components/organizations/NoOrgState';
import { BuildingDetailsWorkspace } from '@/components/estate-portfolio/BuildingDetailsWorkspace';
import { LoadingPanel } from '@/components/estate-portfolio/primitives';

export default function BuildingDetailPage() {
  const { buildingId } = useParams<{ buildingId: string }>();
  const { orgId, loading } = useActiveOrganizationId();
  if (loading) return <LoadingPanel rows={5} />;
  if (!orgId) return <NoOrgState />;
  // The estate-manager layout owns the shell. Reset state on organization changes.
  return <BuildingDetailsWorkspace key={`${orgId}:${buildingId}`} orgId={orgId} buildingId={buildingId} />;
}
