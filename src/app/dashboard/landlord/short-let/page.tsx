import ShortLetWorkspace from '@/app/dashboard/landlord/short-let/ShortLetWorkspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Short-let overview' };

export default function Page() {
  return <ShortLetWorkspace view="overview" />;
}
