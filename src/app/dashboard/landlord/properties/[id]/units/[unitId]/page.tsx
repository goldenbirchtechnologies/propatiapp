import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getUnit } from '../../../../_portfolio/unit';
import { propertyPath } from '../../../../_portfolio/model';
import UnitDetailClient from './UnitDetailClient';

export const metadata = { title: 'Unit details' };

export default async function LandlordUnitDetailPage({
  params,
}: {
  params: Promise<{ id: string; unitId: string }>;
}) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');
  const { id, unitId } = await params;
  const unit = await getUnit(user.id, id, unitId);
  if (!unit) redirect(propertyPath(id));
  return <UnitDetailClient key={unit.id} unit={unit} />;
}
