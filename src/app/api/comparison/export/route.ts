import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { SECTION_NAMES } from '@/lib/comparison';
import { loadComparisonListings } from '@/lib/comparison-server';
import { createComparisonPdf } from '@/lib/comparison-pdf';

const schema = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(4), sections: z.array(z.enum(SECTION_NAMES)).min(1), differencesOnly: z.boolean().default(false), includePhotos: z.boolean().default(false) });
export async function POST(request: NextRequest) {
  try {
    const input = schema.parse(await request.json());
    const user = await getCurrentUser();
    const listings = await loadComparisonListings(input.ids, user?.id, user?.role === 'admin');
    if (listings.length !== new Set(input.ids).size) return NextResponse.json({ error: 'Some selected listings are no longer available.' }, { status: 400 });
    const buffer = await createComparisonPdf({ listings, sections: input.sections, differencesOnly: input.differencesOnly, includePhotos: input.includePhotos });
    return new NextResponse(new Uint8Array(buffer), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="propatibox-comparison.pdf"', 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Choose one to four properties and at least one category.' }, { status: 400 });
    console.error('Comparison export error', error);
    return NextResponse.json({ error: 'Could not generate comparison report.' }, { status: 500 });
  }
}
