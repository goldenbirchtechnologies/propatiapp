import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getProperty } from '../../_portfolio/property';
import { propertiesPath } from '../../_portfolio/model';
import PropertyDetailClient from './PropertyDetailClient';

export const metadata = { title: 'Property details' };

export default async function LandlordPropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');
  const { id } = await params;
  const property = await getProperty(user.id, id);
  if (!property) redirect(propertiesPath);
  return <PropertyDetailClient key={id} property={property} />;
}
