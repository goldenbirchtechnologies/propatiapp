import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { publicListingWhere } from '@/lib/public-listing';

export async function GET(request: NextRequest) {
  const limit = Math.min(48, Math.max(1, Number(request.nextUrl.searchParams.get('limit')) || 12));
  const [listings, total] = await Promise.all([
    prisma.listing.findMany({ where: publicListingWhere, take: limit, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, price: true, pricePeriod: true, area: true, state: true, listingType: true, propertyType: true, bedrooms: true, bathrooms: true, sizeSqm: true, verification: { select: { overallStatus: true } }, images: { where: { isCover: true }, take: 1, select: { url: true } } } }),
    prisma.listing.count({ where: publicListingWhere }),
  ]);
  return NextResponse.json({ data: listings.map((listing) => ({ ...listing, price: Number(listing.price), sizeSqm: listing.sizeSqm ? Number(listing.sizeSqm) : null, image: listing.images[0]?.url || null, verified: listing.verification?.overallStatus === 'certified' })), total });
}
