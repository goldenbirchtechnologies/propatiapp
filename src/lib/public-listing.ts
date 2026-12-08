import type { Prisma } from '@prisma/client';

type PublicationCandidate = {
  title?: string | null;
  description?: string | null;
  listingType?: string | null;
  propertyType?: string | null;
  address?: string | null;
  area?: string | null;
  state?: string | null;
  price?: number | string | { toString(): string } | null;
  pricePeriod?: string | null;
  guestsCount?: number | null;
  bedsCount?: number | null;
  owner?: { fullName?: string | null; email?: string | null; phone?: string | null } | null;
  agent?: { fullName?: string | null; email?: string | null; phone?: string | null } | null;
};

const placeholder = /^(?:test(?:\s+(?:final|listing|property|description|text))?|dev(?:\s+admin)?|demo|sample|placeholder|lorem\s+ipsum|asdf.*|untitled(?:\s+property)?)$/i;

export function publicationIssues(listing: PublicationCandidate): string[] {
  const issues: string[] = [];
  const valid = (value: string | null | undefined, minimum: number) => {
    const text = value?.trim() || '';
    return text.length >= minimum && !placeholder.test(text);
  };
  if (!valid(listing.title, 5)) issues.push('Add a descriptive property title.');
  if (!valid(listing.description, 30)) issues.push('Add a real property description of at least 30 characters.');
  if (!listing.listingType) issues.push('Choose a transaction type.');
  if (!listing.propertyType) issues.push('Choose a property type.');
  if (!valid(listing.address, 5) || !valid(listing.area, 2) || !valid(listing.state, 2)) issues.push('Complete the property location.');
  if (!Number.isFinite(Number(listing.price)) || Number(listing.price) <= 0) issues.push('Enter a valid price.');
  if (listing.listingType === 'short_let') {
    if (listing.pricePeriod !== 'night') issues.push('Set a nightly rate.');
    if (!listing.guestsCount || listing.guestsCount < 1 || !listing.bedsCount || listing.bedsCount < 1) issues.push('Enter guest and bed capacity.');
  }
  if (listing.listingType === 'rent' && !['month', 'year'].includes(listing.pricePeriod || '')) issues.push('Set the rent payment period.');
  const contact = listing.agent || listing.owner;
  if (!contact || !valid(contact.fullName, 3) || (!contact.email && !contact.phone)) issues.push('Add a representative with contact information.');
  return issues;
}

/** Database-side floor for public counts and paging; the full check runs at publication. */
export const publicListingWhere: Prisma.ListingWhereInput = {
  status: 'active',
  title: { notIn: ['Test Final', 'Test Listing', 'Test', 'Dev admin', 'Demo', 'Sample', 'Placeholder'] },
  description: { not: null },
  NOT: [
    { title: { startsWith: 'test', mode: 'insensitive' } },
    { title: { startsWith: 'demo', mode: 'insensitive' } },
    { description: { startsWith: 'test description', mode: 'insensitive' } },
    { description: '' },
  ],
  price: { gt: 0 },
  owner: { fullName: { notIn: ['Dev admin', 'Test', 'Test User'] } },
};
