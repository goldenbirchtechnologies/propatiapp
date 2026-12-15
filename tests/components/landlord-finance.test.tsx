import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it, vi } from 'vitest';
import { periodDates, reportDates, projection } from '@/app/dashboard/landlord/_finance/model';
import Revenue from '@/app/dashboard/landlord/revenue-forecast/RevenueForecastClient';
import Scenario from '@/app/dashboard/landlord/financials/scenario-builder/ScenarioBuilderClient';
import { WalletPanel } from '@/app/dashboard/landlord/_finance/Wallet';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/dashboard/landlord/revenue-forecast',
}));

describe('Landlord finance', () => {
  it('keeps the Lagos month, quarter and year boundaries in exports', () => {
    const boundary = new Date('2025-12-31T23:00:00Z');
    expect(reportDates('year', boundary)).toEqual({ from: '2026-01-01', to: '2026-01-01' });
    expect(reportDates('quarter', new Date('2026-08-30T23:45:00Z'))).toEqual({
      from: '2026-07-01',
      to: '2026-08-31',
    });
    expect(periodDates('2024', '02').to).toBe('2024-02-29');
    expect(periodDates('2026', '12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('uses the same occupancy and expenses for monthly and annual projections', () => {
    expect(projection(2, 100000, 75, 50000)).toEqual({
      gross: 150000,
      net: 100000,
      annual: 1200000,
      breakEven: 25,
    });
    expect(projection(0, 0, 0, 1000)).toEqual({
      gross: 0,
      net: -1000,
      annual: -12000,
      breakEven: null,
    });
    const html = renderToStaticMarkup(
      <Scenario baseRevenue={0} portfolios={{ units: 2, avgMonthlyRent: 100000 }} />,
    );
    expect(html).toContain('₦1,728,000');
    expect(html).toContain('₦176,000');
    expect(html).not.toContain('Lekki Sovereign');
  });
  it('does not report estimates without released payments', () => {
    const html = renderToStaticMarkup(
      <Revenue monthly={[0, 0]} today="2026-02-11" transactions={0} listings={1} />,
    );
    expect(html).toContain('No released payments this year');
    expect(html).not.toMatch(/Monte Carlo|\/api\/payments/);
  });
  it('averages zero months into a forecast that crosses into January', () => {
    const html = renderToStaticMarkup(
      <Revenue
        monthly={[1200000, ...Array(11).fill(0)]}
        today="2026-12-11"
        transactions={1}
        listings={1}
      />,
    );
    expect(html).toContain('Jan 2027 estimate ₦100,000');
    expect(html).toContain('₦300,000');
  });
  it.each([
    [true, 1000, 'bank', true],
    [false, 499, 'bank', true],
    [false, 500, null, true],
    [false, 500, 'bank', false],
  ] as const)(
    'checks wallet lock %s, balance %s and recipient %s before enabling withdrawals',
    (isLocked, availableBalance, recipientCode, disabled) => {
      const html = renderToStaticMarkup(
        <WalletPanel
          reload={() => {}}
          wallet={{
            isLocked,
            availableBalance,
            pendingClearing: 0,
            bankAccount: {
              accountName: 'Tola Bello',
              accountNumber: '0000005678',
              bankName: 'Bank',
              recipientCode,
            },
          }}
        />,
      );
      expect(html.includes('disabled=""')).toBe(disabled);
      expect(html).not.toContain('0000005678');
    },
  );
});
