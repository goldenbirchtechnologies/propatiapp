import { PageHeader } from '@/components/ui';
import BusinessVerificationClient from './BusinessVerificationClient';

export const dynamic = 'force-dynamic';

export default function BusinessVerificationPage() {
  return (
    <div className="p-6 space-y-6">
      <PageHeader title="Business & tax verification" description="Keep your identity, company and tax checks in one place." />
      <BusinessVerificationClient />
    </div>
  );
}
