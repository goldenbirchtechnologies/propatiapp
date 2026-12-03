import { redirect } from 'next/navigation';

export default async function EstateWorkspaceIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/agent/properties/${id}/overview`);
}
