import { redirect } from 'next/navigation';

export default function EstateManagerUnitsPage() {
  redirect('/dashboard/estate-manager/portfolio?tab=units');
}
