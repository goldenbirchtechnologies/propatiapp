import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import Pricing from '@/app/(public)/pricing/Pricing';
import { collectionFees } from '@/lib/collection-fees';
import { money, plans, price, rolePlans } from '@/lib/plans';

const session = vi.hoisted(() => ({ isSignedIn: false }));
vi.mock('@clerk/nextjs', () => ({ useAuth: () => session }));
vi.mock('next/image', () => ({ default: () => null }));

describe('Public pricing', () => {
  it.each(['landlord', 'agent', 'estate_manager', 'tenant'])(
    'carries the selected %s plan through registration',
    (role) => {
      session.isSignedIn = false;
      const html = renderToStaticMarkup(
        <Pricing initialRole={role} initialAnnual vatEnabled={false} />
      );
      const cadence = role === 'tenant' ? 'once' : 'annual';
      const ids = rolePlans(role);
      expect(html.match(/<article/g)).toHaveLength(ids.length);
      expect(html).toContain('/sign-up?role=' + role);
      for (const id of ids.filter((id) => plans[id].monthly)) {
        expect(html).toContain(money(price(id, cadence)));
        expect(html).toContain(encodeURIComponent(`/onboarding?plan=${id}&cadence=${cadence}`));
      }
    }
  );

  it('links members to review and uses the checkout calculation including VAT', () => {
    session.isSignedIn = true;
    const html = renderToStaticMarkup(<Pricing initialRole="admin" vatEnabled />);
    expect(html).toContain('/subscription?plan=LANDLORD_PRO&amp;cadence=monthly');
    expect(html).not.toContain('/sign-up');
    const fees = collectionFees('service_charge', 10000000, {
      plan: 'ESTATE_STARTER',
      vat: true,
    });
    expect(html).toContain(money(fees.amount));
    expect(html).toContain(money(fees.vat));
  });
});
