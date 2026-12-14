import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getPortfolio } from '../_portfolio/data';
import PropertiesClient from './PropertiesClient';

export const metadata = {
  title: 'My properties',
  description: 'Manage properties, units and marketplace listings.',
};

export default async function LandlordPropertiesPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');
  return <PropertiesClient assets={await getPortfolio(user.id)} />;
}
