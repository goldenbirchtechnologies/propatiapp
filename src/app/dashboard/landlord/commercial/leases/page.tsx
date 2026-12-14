import AgreementPage from '@/app/dashboard/landlord/agreements/AgreementPage';

export const metadata = { title: 'Commercial leases' };

export default function Page() {
  return <AgreementPage view="leases" />;
}
