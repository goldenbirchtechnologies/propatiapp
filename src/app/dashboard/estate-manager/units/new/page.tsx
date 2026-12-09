import { redirect } from 'next/navigation';

export default function EstateManagerNewUnitPage() {
  redirect('/dashboard/estate-manager/portfolio?tab=units&addUnit=1');
}
