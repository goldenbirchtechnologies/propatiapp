import ShortLetWorkspace from '@/app/dashboard/landlord/short-let/ShortLetWorkspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payments & earnings' };

export default function Page() {
  return <ShortLetWorkspace view="earnings" />;
}
