import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { loadComparisonListings } from '@/lib/comparison-server';
import { resolveComparisonShare } from '@/lib/comparison-share';

export async function GET(request: NextRequest) {
  const shareToken = request.nextUrl.searchParams.get('share');
  let ids = (request.nextUrl.searchParams.get('ids') || '').split(',').filter(Boolean);
  if (ids.length > 4 || ids.some(id => id.length > 100)) return NextResponse.json({ error: 'Select up to four properties.' }, { status: 400 });
  try {
    if (shareToken) {
      const share = await resolveComparisonShare(shareToken);
      if (!share) return NextResponse.json({ error: 'This comparison link has expired or been revoked.' }, { status: 404 });
      ids = Array.isArray(share.listingIds) ? share.listingIds.filter((id): id is string => typeof id === 'string') : [];
    }
    const user = shareToken ? null : await getCurrentUser();
    const listings = await loadComparisonListings(ids, user?.id, user?.role === 'admin');
    return NextResponse.json({ listings, unavailableIds: ids.filter(id => !listings.some(listing => listing.id === id)), updatedAt: listings.length ? listings.map(listing => listing.updatedAt).sort().at(-1) : null }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Comparison GET error', error);
    return NextResponse.json({ error: 'Could not load comparison.' }, { status: 500 });
  }
}
