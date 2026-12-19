import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import { ShortletDetail } from '@/app/(public)/listings/[id]/shortlet-detail';

const listing = {
  id: 'lagoon',
  title: 'Lagoon suite',
  propertyStructure: 'apartment',
  privacyType: 'private_room',
  area: 'Lekki',
  state: 'Lagos',
  guestsCount: 3,
  bedsCount: 2,
  bedrooms: 1,
  bathrooms: 1,
  houseRules: ['No pets'],
  safetyDisclosures: {
    exterior_security_camera_present: true,
    weapons_on_property: false,
  },
};
const props = {
  listing,
  header: <h1>{listing.title}</h1>,
  images: ['/cover.jpg', '/kitchen.jpg', '/balcony.jpg', '/bed.jpg', '/living.jpg'],
  certified: true,
  host: { fullName: 'Amaka Okafor' },
  hostRole: 'Property owner',
  amenities: ['Wi-Fi', 'Inverter'],
  onMessage: vi.fn(),
  onAmenities: vi.fn(),
  feedback: '',
  more: null,
  selection: {
    checkIn: '2030-03-30',
    checkOut: '2030-04-01',
    capacity: 3,
    adults: 2,
    children: 1,
    onAdults: vi.fn(),
    onChildren: vi.fn(),
    onDates: vi.fn(),
  },
  price: 48000,
  quote: { nights: 2, totalPrice: 105500, basePrice: 48000 },
  loading: false,
  error: '',
  onBook: vi.fn(),
};

describe('shortlet listing', () => {
  it.each(['en', 'ha', 'ig', 'yo'] as const)(
    'renders the host, gallery and quoted price in %s',
    (locale) => {
      const html = renderToStaticMarkup(
        <ShortletDetail {...props}>Details</ShortletDetail>,
        locale
      );
      expect(html.indexOf('Lagoon suite')).toBeLessThan(html.indexOf('/cover.jpg'));
      expect(html).toContain('/living.jpg');
      expect(html).toContain('Amaka Okafor');
      expect(html).toContain('₦48,000');
      expect(html).toContain('₦105,500');
      expect(html).not.toContain('₦96,000');
      expect(html).not.toContain('stayDetail.');
      expect(html).toContain('No pets');
      expect(html).toContain('#stay-verification');
    }
  );

  it('shows the guest breakdown, capacity and named safety disclosures', () => {
    const html = renderToStaticMarkup(<ShortletDetail {...props}>Details</ShortletDetail>);
    expect(html).toContain('3 guests');
    expect(html).toContain('1 bedroom');
    expect(html).toContain('2 beds');
    expect(html).toContain('Private room');
    expect(html).toMatch(/aria-label="\+ Adults" disabled/);
    expect(html).toMatch(/aria-label="\+ Children" disabled/);
    expect(html).toContain('Outdoor security camera · Yes');
    expect(html).toContain('Weapons on the property · No');
  });

  it('keeps incomplete listings honest and withholds booking when availability fails', () => {
    const html = renderToStaticMarkup(
      <ShortletDetail
        {...props}
        certified={false}
        images={[]}
        host={null}
        listing={{ id: 'studio', title: 'Studio' }}
        quote={null}
        error="Dates unavailable"
      >
        Details
      </ShortletDetail>
    );
    expect(html).toContain('Dates unavailable');
    expect(html).toContain('href="#stay-calendar"');
    expect(html).not.toContain('#stay-verification');
    expect(html).not.toContain('Continue to booking');
    expect(html).not.toContain('₦105,500');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('undefined');
  });

  it('renders hotel room selection and a grouped hotel tour', () => {
    const html = renderToStaticMarkup(
      <ShortletDetail
        {...props}
        listing={{
          ...listing,
          propertyStructure: 'hotel',
          hotelRooms: [
            { id: 'room-101', unitNumber: '101', name: 'Standard Double Room', price: 42000, images: ['/room-101.jpg'] },
            { id: 'room-202', unitNumber: '202', name: 'Superior Twin Room', price: 52000, images: ['/room-202.jpg'] },
          ],
        }}
        images={['/overview.jpg', '/room-101.jpg', '/room-202.jpg']}
        overviewImages={['/overview.jpg']}
        selectedRoomId="room-101"
        onRoomSelect={vi.fn()}
      >
        Details
      </ShortletDetail>
    );
    expect(html).toContain('Hotel tour');
    expect(html).toContain('Choose your room');
    expect(html).toContain('Standard Double Room');
    expect(html).toContain('/room-202.jpg');
  });
});
