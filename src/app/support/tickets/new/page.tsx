import { getCurrentUserWithProfile } from '@/lib/auth';
import SupportTicketForm from '@/components/support/SupportTicketForm';

export default async function NewSupportTicketPage({ searchParams }: { searchParams: Promise<{ department?: string; relatedListingId?: string; relatedPropertyId?: string; relatedAgreementId?: string; relatedTransactionId?: string; relatedBookingId?: string; relatedMaintenanceTicketId?: string }> }) {
  const user = await getCurrentUserWithProfile();
  if (!user) return null;
  const params = await searchParams;
  return <SupportTicketForm initialDepartment={params.department} initialContext={{ relatedListingId: params.relatedListingId, relatedPropertyId: params.relatedPropertyId, relatedAgreementId: params.relatedAgreementId, relatedTransactionId: params.relatedTransactionId, relatedBookingId: params.relatedBookingId, relatedMaintenanceTicketId: params.relatedMaintenanceTicketId }} />;
}
