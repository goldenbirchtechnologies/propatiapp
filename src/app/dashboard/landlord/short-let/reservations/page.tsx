import ShortLetWorkspace from '@/app/dashboard/landlord/short-let/ShortLetWorkspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reservations' };

export default function Page() {
  return <ShortLetWorkspace view="reservations" />;
}
