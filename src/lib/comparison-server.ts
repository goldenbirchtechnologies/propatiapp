import 'server-only';
import { prisma } from '@/lib/prisma';
import { publicListingWhere, publicationIssues } from '@/lib/public-listing';
import type { ComparisonListing, ComparisonDocument, EvidenceStatus } from '@/lib/comparison';

function layerStatus(status: string | null | undefined, submitted = false): EvidenceStatus {
  if (status === 'approved') return 'verified';
  if (status === 'rejected') return 'failed';
  return submitted ? 'pending' : 'not_submitted';
}
function strings(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  return [];
}
function coordinates(value: unknown) {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const lat = Number(raw.lat ?? raw.latitude);
  const lng = Number(raw.lng ?? raw.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export async function loadComparisonListings(ids: string[], viewerId?: string | null, isAdmin = false): Promise<ComparisonListing[]> {
  const unique = Array.from(new Set(ids)).slice(0, 4);
  if (!unique.length) return [];
  const records = await prisma.listing.findMany({
    where: { ...publicListingWhere, id: { in: unique } },
    include: {
      images: { where: { isCover: true }, take: 1, select: { url: true } },
      owner: { select: { id: true, fullName: true, email: true, phone: true } },
      agent: { select: { fullName: true, email: true, phone: true } },
      verification: { include: { documents: { where: { deletedAt: null }, select: { id: true, documentType: true, fileName: true, uploadedAt: true, url: true } }, reviewer: { select: { fullName: true } } } },
      documents: { where: { accessControl: 'public' }, select: { id: true, name: true, type: true, url: true, createdAt: true } },
      marketingListings: { where: { status: 'published', approvalStatus: 'approved' }, orderBy: { updatedAt: 'desc' }, take: 1, select: { title: true, description: true, price: true, pricePeriod: true, media: true } },
    },
  });
  const mapped = records.filter(record => {
    const marketing = record.marketingListings[0];
    return publicationIssues({ ...record, title: marketing?.title || record.title, description: marketing?.description || record.description }).length === 0;
  }).map((record): ComparisonListing => {
    const marketing = record.marketingListings[0];
    const verification = record.verification;
    const privileged = isAdmin || viewerId === record.ownerId;
    const publicDocs: ComparisonDocument[] = record.documents.map(d => ({ id: d.id, name: d.name, type: d.type, status: 'not_verified', uploadedAt: d.createdAt.toISOString(), verifiedAt: null, source: 'Public listing document', publicUrl: d.url }));
    const privateDocs: ComparisonDocument[] = privileged && verification ? verification.documents.map(d => ({ id: d.id, name: d.fileName || d.documentType, type: d.documentType, status: 'not_verified', uploadedAt: d.uploadedAt.toISOString(), verifiedAt: null, source: 'Private verification submission; individual review not recorded', publicUrl: d.url })) : [];
    const allApproved = !!verification && verification.overallStatus === 'certified' && [verification.l1Status, verification.l2Status, verification.l3Status, verification.l4Status, verification.l5Status].every(status => status === 'approved');
    const status: EvidenceStatus = allApproved ? 'verified' : verification?.overallStatus === 'rejected' || verification?.overallStatus === 'frozen' ? 'failed' : verification?.overallStatus === 'in_progress' ? 'pending' : 'not_verified';
    const media = marketing && Array.isArray(marketing.media) ? marketing.media.find((item): item is string => typeof item === 'string') : null;
    return {
      id: record.id, reference: record.id, title: marketing?.title || record.title, address: record.address, area: record.area, city: record.city, state: record.state,
      listingType: record.listingType, propertyType: record.propertyType, status: record.expiresAt && record.expiresAt <= new Date() ? 'expired' : record.status, price: Number(marketing?.price || record.price), pricePeriod: marketing?.pricePeriod || record.pricePeriod,
      cautionDeposit: record.cautionDeposit == null ? null : Number(record.cautionDeposit), serviceCharge: record.serviceCharge == null ? null : Number(record.serviceCharge),
      agreementFee: record.agreementFee == null ? null : Number(record.agreementFee), agencyFee: record.agencyFee == null ? null : Number(record.agencyFee), stampDuty: record.stampDuty == null ? null : Number(record.stampDuty),
      bedrooms: record.bedrooms, bathrooms: record.bathrooms, toilets: record.toilets, sizeSqm: record.sizeSqm == null ? null : Number(record.sizeSqm), floors: record.floors,
      furnished: record.furnished, parkingSpaces: record.parkingSpaces, amenities: strings(record.amenities), availableFrom: record.availableFrom?.toISOString() || null,
      publishedAt: record.publishedAt?.toISOString() || null, expiresAt: record.expiresAt?.toISOString() || null, updatedAt: record.updatedAt.toISOString(), minimumStay: record.minimumStay,
      guestsCount: record.guestsCount, bedsCount: record.bedsCount, houseRules: strings(record.houseRules), coverImage: media || record.images[0]?.url || null,
      agentName: record.agent?.fullName || null, ownerName: privileged ? record.owner.fullName : null,
      coordinates: coordinates(record.coordinates),
      verification: { status, overallStatus: verification?.overallStatus || null, reviewedAt: verification?.reviewedAt?.toISOString() || null, updatedAt: verification?.updatedAt?.toISOString() || null,
        documentReviewStatus: verification ? layerStatus(verification.l1Status, !!verification.l1SubmittedAt) : 'not_submitted',
        titleStatus: 'not_verified',
        identityStatus: verification ? layerStatus(verification.l2Status, !!verification.l2IdType) : 'not_submitted',
        inspectionStatus: verification ? layerStatus(verification.l4Status, !!verification.l4ScheduledAt) : 'not_submitted',
        reviewerName: privileged ? verification?.reviewer?.fullName || null : null, documents: [...publicDocs, ...privateDocs] },
    };
  });
  return unique.flatMap(id => mapped.filter(item => item.id === id));
}
