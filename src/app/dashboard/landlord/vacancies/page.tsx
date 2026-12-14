import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { getOnboardingSnapshot } from '@/lib/onboarding/status';
import { prisma } from '@/lib/prisma';
import { photoQuery } from '../_portfolio/data';
import VacanciesClient, { type Vacancy } from './VacanciesClient';

export const metadata = { title: 'Vacancies – Landlord' };

export default async function LandlordVacanciesPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  const [listings, spaces, snapshot] = await Promise.all([
    prisma.listing.findMany({
      where: {
        ownerId: user.id,
        status: { in: ['active', 'draft'] },
        OR: [{ spaceId: null }, { space: { operationalStatus: 'available' } }],
        AND: [{ OR: [{ unitId: null }, { unit: { occupancy: 'VACANT' } }] }],
      },
      select: {
        id: true,
        title: true,
        propertyId: true,
        spaceId: true,
        unitId: true,
        propertyType: true,
        listingType: true,
        status: true,
        price: true,
        pricePeriod: true,
        serviceCharge: true,
        bedrooms: true,
        bathrooms: true,
        sizeSqm: true,
        verificationTier: true,
        address: true,
        area: true,
        state: true,
        createdAt: true,
        images: { ...photoQuery, take: 1 },
        space: { select: { identifier: true, property: { select: { category: true } } } },
        unit: { select: { unitNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.space.findMany({
      where: {
        property: { ownerId: user.id },
        operationalStatus: 'available',
        listings: { none: { status: { in: ['active', 'draft'] } } },
      },
      select: {
        id: true,
        identifier: true,
        createdAt: true,
        propertyId: true,
        category: { select: { spaceType: true } },
        photos: { ...photoQuery, take: 1 },
        property: {
          select: {
            name: true,
            address: true,
            city: true,
            state: true,
            category: true,
            photos: { ...photoQuery, take: 1 },
          },
        },
      },
    }),
    process.env.REQUIRE_ONBOARDING_FOR_LISTINGS === 'true' ? getOnboardingSnapshot(user.id) : null,
  ]);
  const now = Date.now();
  const age = (createdAt: Date) => Math.max(0, Math.floor((now - createdAt.getTime()) / 86400000));
  // Prefer a live listing over older drafts for the same space or legacy unit.
  const seen = new Set<string>();
  const rows: Vacancy[] = [];
  for (const item of listings.sort(
    (a, b) => Number(b.status === 'active') - Number(a.status === 'active')
  )) {
    const key = item.spaceId ?? item.unitId ?? item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      id: item.id,
      title: item.title,
      propertyId: item.propertyId,
      identifier: item.space?.identifier ?? item.unit?.unitNumber,
      category:
        item.space?.property.category ??
        (item.listingType === 'commercial' ? 'commercial' : 'residential'),
      type: item.propertyType ?? item.listingType,
      cover: item.images[0]?.url,
      status: item.status === 'active' ? 'active' : 'draft',
      address: item.address,
      area: item.area,
      state: item.state,
      days: age(item.createdAt),
      price: Number(item.price),
      period: item.listingType === 'sale' ? 'total' : item.pricePeriod || 'month',
      service: Number(item.serviceCharge),
      beds: item.bedrooms,
      baths: item.bathrooms,
      size: Number(item.sizeSqm),
      tier: item.verificationTier,
    });
  }
  for (const space of spaces) {
    const p = space.property;
    rows.push({
      id: space.id,
      propertyId: space.propertyId,
      title: p.name,
      identifier: space.identifier,
      category: p.category,
      type: space.category.spaceType,
      status: 'unlisted',
      address: p.address,
      area: p.city,
      state: p.state,
      cover: space.photos[0]?.url ?? p.photos[0]?.url,
      days: age(space.createdAt),
      price: null,
      period: '',
    });
  }
  return (
    <VacanciesClient
      rows={rows}
      publishBlocked={Boolean(snapshot?.required && snapshot.status !== 'completed')}
    />
  );
}
