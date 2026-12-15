import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it } from 'vitest';
import ShortLetClient, {
  type BookingRow,
  type ShortLetView,
} from '@/app/dashboard/landlord/short-let/ShortLetClient';
import { getWorkspaceTabs, getWorkspaceContext } from '@/lib/workspace-navigation';

const stay: BookingRow = {
  id: 'b1',
  guestId: 'g1',
  guestName: 'Ayoola',
  guestEmail: 'guest@example.com',
  listingId: 'prop',
  listingTitle: 'Marina View',
  checkIn: '2026-12-15',
  checkOut: '2026-12-17',
  nights: 2,
  totalPrice: 250000,
  paymentStatus: 'paid',
  status: 'confirmed',
  ownerAmount: 210000,
  transactionStatus: 'released',
};
const render = (view: ShortLetView, bookings: BookingRow[]) =>
  renderToStaticMarkup(
    <ShortLetClient
      view={view}
      bookings={bookings}
      today="2026-12-14"
      slots={[{ listingId: 'prop', date: '2026-12-18', status: 'blocked', reason: 'Repairs' }]}
      listings={[{ id: 'prop', title: 'Marina View' }]}
    />,
  );

describe('Landlord short-let management', () => {
  it('keeps all five sections accessible and highlights the correct one, including earnings', () => {
    const { tabs } = getWorkspaceTabs('landlord', '/dashboard/landlord/short-let');
    expect(tabs.map((t) => t.label)).toEqual([
      'Overview',
      'Reservations',
      'Availability',
      'Guests',
      'Payments & earnings',
    ]);
    for (const tab of tabs) {
      expect(tab.href).toMatch(/^\/dashboard\/landlord\//);
      expect(getWorkspaceContext('landlord', tab.href)?.tab?.href).toBe(tab.href);
      expect(getWorkspaceTabs('landlord', tab.href).tabs).toEqual(tabs);
    }
  });
  it('shows requests and confirmed arrivals separately', () => {
    const html = render('overview', [
      stay,
      { ...stay, id: 'b2', guestName: 'Rita', status: 'pending', paymentStatus: 'pending' },
    ]);
    expect(html).toContain('Rita');
    expect(html).toContain('Ayoola');
    expect(html).not.toContain('/dashboard/agent/');
  });
  it('keeps checkout open, respects blocks and excludes cancellations', () => {
    const html = render('calendar', [
      stay,
      { ...stay, id: 'x', status: 'cancelled', checkIn: '2026-12-14' },
    ]);
    for (const label of ['14 available', '15 booked', '16 booked', '17 available', '18 blocked']) {
      expect(html).toContain('2026-12-' + label);
    }
  });
  it('groups repeat guests without dropping their booking history', () => {
    const html = render('guests', [stay, { ...stay, id: 'b2' }]);
    expect(html).toContain('2 bookings');
    expect(html).toContain('b1');
    expect(html).toContain('b2');
  });
  it('reports only recorded payouts and excludes cancelled reservations from paid totals', () => {
    const html = render('earnings', [stay, { ...stay, id: 'b2', status: 'cancelled' }]);
    expect(html).toContain('₦250,000');
    expect(html).toContain('₦210,000');
    expect(html).not.toContain('₦500,000');
    expect(render('earnings', [{ ...stay, ownerAmount: null }])).toContain('Unavailable');
  });
  it.each(['guests', 'reservations', 'overview', 'earnings'] as const)(
    'offers a useful empty state for %s',
    (view) => {
      expect(render(view, [])).toContain('Manage properties');
    },
  );
});
