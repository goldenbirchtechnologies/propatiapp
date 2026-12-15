import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { EmptyRecords, WorkspaceHeading } from '../EstateWorkspace';
import { prisma } from '@/lib/prisma';
import { formatNaira, formatDateLong } from '@/lib/utils';
import { FileText, Download, ArrowRight, Plus, Paperclip } from 'lucide-react';

export const dynamic = 'force-dynamic';

function formatBytes(value: bigint | null): string {
  if (!value) return '—';
  const n = Number(value);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function EstateManagerLeaseNegotiationPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'estate_manager') redirect('/dashboard');

  const memberships = await prisma.orgMember.findMany({
    where: { userId: user.id, status: 'active' },
    select: { orgId: true },
  });
  const orgIds = memberships.map((m) => m.orgId);

  const agreement = orgIds.length
    ? await prisma.agreement.findFirst({
        where: {
          listing: { orgListings: { some: { orgId: { in: orgIds } } } },
          status: { in: ['draft', 'pending_landlord', 'pending_tenant'] },
        },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          status: true,
          rentAmount: true,
          rentPeriod: true,
          serviceCharge: true,
          cautionDeposit: true,
          startDate: true,
          endDate: true,
          listing: {
            select: {
              id: true,
              title: true,
              price: true,
              pricePeriod: true,
              serviceCharge: true,
              cautionDeposit: true,
            },
          },
        },
      })
    : null;

  const documents = agreement?.listing
    ? await prisma.document.findMany({
        where: { listingId: agreement.listing.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { id: true, name: true, url: true, sizeBytes: true, createdAt: true, type: true },
      })
    : [];

  const terms = agreement
    ? [
        {
          term: 'Rent',
          original: agreement.listing.price
            ? `${formatNaira(Number(agreement.listing.price))}${agreement.listing.pricePeriod ? ` /${agreement.listing.pricePeriod}` : ''}`
            : '—',
          proposed: agreement.rentAmount
            ? `${formatNaira(Number(agreement.rentAmount))}${agreement.rentPeriod ? ` /${agreement.rentPeriod}` : ''}`
            : '—',
        },
        {
          term: 'Lease duration',
          original: 'Per listing terms',
          proposed:
            agreement.startDate && agreement.endDate
              ? `${formatDateLong(agreement.startDate)} → ${formatDateLong(agreement.endDate)}`
              : 'Not set',
        },
        {
          term: 'Service charge',
          original: agreement.listing.serviceCharge
            ? formatNaira(Number(agreement.listing.serviceCharge))
            : '—',
          proposed: agreement.serviceCharge ? formatNaira(Number(agreement.serviceCharge)) : '—',
        },
        {
          term: 'Security deposit',
          original: agreement.listing.cautionDeposit
            ? formatNaira(Number(agreement.listing.cautionDeposit))
            : '—',
          proposed: agreement.cautionDeposit ? formatNaira(Number(agreement.cautionDeposit)) : '—',
        },
      ]
    : [];

  return (
    <ErrorBoundary>
      <div className="em-work">
        <WorkspaceHeading
          title={copyText('sections.leaseNegotiation')}
          description={
            agreement?.listing.title ??
            'Compare the latest draft with the original listing and review supporting documents.'
          }
        >
          {agreement ? (
            <Link
              className="ew-button ew-primary"
              href={`/dashboard/estate-manager/agreements/${agreement.id}`}
            >
              View agreement <ArrowRight size={16} />
            </Link>
          ) : (
            <Link className="ew-button ew-primary" href="/dashboard/estate-manager/agreements/new">
              <Plus size={18} /> {copyText('workspace.createAgreement')}
            </Link>
          )}
        </WorkspaceHeading>
        {!agreement ? (
          <section className="ew-panel">
            <EmptyRecords
              kind="negotiation"
              title="No lease in negotiation"
              description="When a lease is in draft or awaiting signature, its rent, dates, charges and listing documents will appear here."
              href="/dashboard/estate-manager/agreements"
              action="View agreements"
            />
          </section>
        ) : (
          <div className="ew-split">
            <section className="ew-panel">
              <header className="ew-section-head">
                <h2>Lease terms</h2>
                <span className="ew-tag">
                  {agreement.status === 'draft'
                    ? 'Draft'
                    : agreement.status === 'pending_landlord'
                      ? 'Awaiting landlord'
                      : 'Awaiting tenant'}
                </span>
              </header>
              <table className="ew-terms">
                <thead>
                  <tr>
                    <th>Term</th>
                    <th>Original listing</th>
                    <th>Proposed terms</th>
                  </tr>
                </thead>
                <tbody>
                  {terms.map((item) => (
                    <tr key={item.term}>
                      <th scope="row">{item.term}</th>
                      <td>{item.original}</td>
                      <td>{item.proposed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="ew-panel">
              <header className="ew-section-head">
                <h2>Documents</h2>
                <Paperclip size={17} />
              </header>
              {documents.length === 0 ? (
                <p className="ew-pad text-muted-foreground">This listing has no documents yet.</p>
              ) : (
                documents.map((doc) => (
                  <Link
                    key={doc.id}
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ew-row"
                    aria-label={`Download ${doc.name}`}
                  >
                    <FileText size={18} />
                    <span>
                      {doc.name}
                      <small>
                        {doc.type} · {formatDateLong(doc.createdAt)} · {formatBytes(doc.sizeBytes)}
                      </small>
                    </span>
                    <Download size={16} />
                  </Link>
                ))
              )}
            </section>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
