import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import { RentalDetail } from '@/app/(public)/listings/[id]/rental-detail';
import { RentalPricing } from '@/app/(public)/listings/[id]/rental-pricing';

const listing = {
  id: 'garden',
  title: 'Garden flat',
  price: '880000',
  pricePeriod: 'year',
  bedrooms: 2,
  bathrooms: 1,
  propertyType: 'apartment',
};
const context = new URLSearchParams('from=rent&location=Lekki');
const props = {
  listing,
  images: [],
  location: 'Lekki',
  origin: { href: '/rentals?location=Lekki', context },
  certified: false,
  broker: null,
  charges: [],
  saved: false,
  saving: false,
  onSave: vi.fn(),
  onReport: vi.fn(),
  compare: null,
  workspace: null,
  note: '',
  onNote: vi.fn(),
  onAction: vi.fn(),
  feedback: '',
};

describe('rental detail', () => {
  it.each(['en', 'ha', 'ig', 'yo'] as const)(
    'renders guest pricing without inventing media or certification (%s)',
    (locale) => {
      const html = renderToStaticMarkup(
        <RentalDetail {...props}>
          <p>Details</p>
        </RentalDetail>,
        locale,
      );
      expect(html).toContain('Garden flat');
      expect(html).toContain('₦880,000');
      expect(html).toContain('href="/rentals?location=Lekki"');
      expect(html).not.toContain('rentalDetail.');
      expect(html).not.toContain('Verified');
      expect(html).not.toContain('<table');
      expect(html).not.toContain('unsplash.com');
    },
  );

  it('links to an existing application and shows the exact listing media count', () => {
    const html = renderToStaticMarkup(
      <RentalDetail
        {...props}
        certified
        application="/dashboard/tenant/applications/current"
        images={['/first.jpg', '/second.jpg']}
      >
        <p>Details</p>
      </RentalDetail>,
    );
    expect(html).toContain('Track application');
    expect(html).toContain('Verified');
    expect(html).toContain('See all photos (2)');
    expect(html).toContain('Photo 2 of 2');
    expect(html).toContain('/first.jpg');
  });

  it('keeps the current unit’s move-in costs separate from other monthly and annual options', () => {
    const html = renderToStaticMarkup(
      <RentalPricing
        listing={{
          ...listing,
          rentalUnits: [
            { id: 'studio', title: 'Studio', price: 55000, pricePeriod: 'month', bedrooms: 1 },
          ],
        }}
        context={context}
        charges={[['Deposit', 120000]]}
        compare={null}
      />,
    );
    expect(html).toContain('₦1,000,000');
    expect(html).toContain('₦55,000 / month');
    expect(html).toContain('href="/listings/studio?from=rent&amp;location=Lekki"');
    expect(html.indexOf('Studio')).toBeLessThan(html.indexOf('Garden flat'));
  });
});
