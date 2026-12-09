import { redirect } from 'next/navigation';

export default function EstateManagerListingsPage() {
  redirect('/dashboard/estate-manager/portfolio?tab=listings');
}
