import { describe, it, expect, vi } from 'vitest';
import { GuestReviews } from '@/app/(public)/listings/[id]/stay-reviews';
import { type StayReviews } from '@/lib/stay-reviews';
import { renderToStaticMarkup } from './render-localized';

const sample: StayReviews = {
  count: 1,
  average: 4,
  distribution: [0, 0, 0, 1, 0],
  categories: {
    cleanliness: 5,
    accuracy: null,
    checkIn: null,
    communication: 4,
    location: null,
    value: 4,
  },
  reviews: [
    {
      id: 'a',
      firstName: 'Ada',
      rating: 4,
      nights: 3,
      createdAt: '2026-02-02T10:00:00Z',
      comment: 'Quiet room.',
    },
  ],
  eligibleStays: [],
};
const view = (changes: Partial<StayReviews> = {}) => (
  <GuestReviews
    state={{
      data: { ...sample, ...changes },
      loading: false,
      error: false,
      notice: undefined,
      listingId: 'shortlet',
      more: vi.fn(),
      retry: vi.fn(),
      refresh: vi.fn(),
    }}
  />
);

describe('shortlet guest reviews', () => {
  it('shows verified comments, category averages and the distribution to visitors', () => {
    const html = renderToStaticMarkup(view());
    for (const text of [
      '4.00',
      '1 review',
      'Ada',
      'Verified stay',
      'Quiet room.',
      'Cleanliness',
      'Accuracy',
      'Check-in',
      'Communication',
      'Location',
      'Value',
      '4 out of 5',
    ])
      expect(html).toContain(text);
    expect(html.match(/<meter/g)).toHaveLength(5);
    expect(html).not.toContain('Write a review');
    expect(html).not.toContain('Show more reviews');
  });
  it('offers the form for unreviewed stays and pagination for more comments', () => {
    const html = renderToStaticMarkup(
      view({
        count: 7,
        eligibleStays: [{ id: 'stay', checkIn: '2026-01-01', checkOut: '2026-01-04' }],
      })
    );
    expect(html).toContain('Write a review');
    expect(html).toContain('Show more reviews');
  });
  it('shows no invented rating on a new shortlet', () => {
    const html = renderToStaticMarkup(view({ count: 0, average: null, reviews: [] }));
    expect(html).toContain('No reviews yet');
    expect(html).toContain('Only guests who have completed a stay here');
    expect(html).not.toContain('<meter');
    expect(html).not.toContain('Write a review');
  });
  it.each(['yo', 'ig', 'ha'] as const)('renders translated scores and comments in %s', (locale) => {
    const html = renderToStaticMarkup(view(), locale);
    expect(html).toContain('Quiet room.');
    expect(html).not.toContain('stayReviews.');
    expect(html).not.toContain('Verified stay');
  });
});
