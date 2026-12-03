import { redirect } from 'next/navigation';

export default async function UnitWorkspaceIndex({ params }: { params: Promise<{ id: string; unitId: string }> }) {
  const { id, unitId } = await params;
  redirect(`/dashboard/agent/properties/${id}/units/${unitId}/overview`);
}
