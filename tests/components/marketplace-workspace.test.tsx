import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it, vi } from 'vitest';
import { eventMeta, eventHref } from '@/components/notifications/events';
import { NotificationsDropdown } from '@/components/notifications/notifications-dropdown';
import ShortletDetails from '@/app/dashboard/landlord/listing/new/ShortletDetails';
import FeeBreakdown from '@/app/dashboard/landlord/listing/new/FeeBreakdown';
import SupportCenter from '@/components/support/SupportCenter';
import { SUPPORT_DEPARTMENTS } from '@/lib/support';

describe('Notification navigation', () => {
  it('preserves a conversation title and recognises inspection bookings sent as system events', () => {
    expect(eventMeta({ type: 'message', title: 'New conversation' })).toMatchObject({
      title: 'New conversation',
      category: 'messages',
    });
    expect(
      eventMeta({
        type: 'system',
        title: 'Viewing confirmed',
        data: { inspectionBookingId: 'booking' },
      }).category
    ).toBe('properties');
    expect(eventMeta({ type: 'payment', title: 'Rent received' }).category).toBe('payments');
  });

  it('opens the linked conversation or the landlord inspection list when there is no explicit destination', () => {
    expect(eventHref({ type: 'message', data: { conversationId: 'a&b' } }, 'landlord')).toBe(
      '/dashboard/landlord/messages?conversationId=a%26b'
    );
    expect(eventHref({ type: 'system', data: { inspectionBookingId: 'id' } }, 'landlord')).toBe(
      '/dashboard/landlord/inspections'
    );
    expect(eventHref({ type: 'system', data: { inspectionBookingId: 'id' } }, 'tenant')).toBeNull();
  });

  it('keeps the role inbox reachable while loading, including a custom inbox link', () => {
    const render = (href?: string) =>
      renderToStaticMarkup(
        <NotificationsDropdown
          isOpen
          userRole="estate_manager"
          viewAllHref={href}
          onClose={vi.fn()}
        />
      );
    expect(render()).toContain('href="/dashboard/estate-manager/notifications"');
    expect(render('/custom/inbox')).toContain('href="/custom/inbox"');
  });
});

describe('Listing and support screens', () => {
  it('shows the shortlet total and host payout above the fee details', () => {
    const html = renderToStaticMarkup(
      <FeeBreakdown monthlyRent={250000} pricePeriod="night" listingType="short_let" />
    );
    const summary = html.split('<details')[0];
    expect(summary).toContain('275,000');
    expect(summary).toContain('233,875');
    expect(html).not.toContain('Agency fee rate');
  });

  it('keeps selected highlights available and disables additional choices at the limit', () => {
    const html = renderToStaticMarkup(
      <ShortletDetails value={{ highlights: ['Unique', 'Stylish'] }} onChange={vi.fn()} />
    );
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html.match(/disabled=""/g)).toHaveLength(4);
    expect(html).toContain('Safety disclosures');
  });

  it('retains all departments and ticket actions when there is no activity', () => {
    const html = renderToStaticMarkup(<SupportCenter articles={[]} tickets={[]} faqs={[]} />);
    for (const { slug } of SUPPORT_DEPARTMENTS)
      expect(html).toContain('href="/support/' + slug + '"');
    expect(html).toContain('href="/support/tickets/new"');
    expect(html).toContain('href="/support/tickets"');
    expect(html).toContain('href="/support/tickets/new?department=safety_fraud_disputes"');
  });
});
