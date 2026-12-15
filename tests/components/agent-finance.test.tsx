import { renderToStaticMarkup } from './render-localized';
import { describe, expect, it, vi } from 'vitest';
import AgentWorkspaceNavigation from '@/components/layout/AgentWorkspaceNavigation';
import AgentReputationClient from '@/app/dashboard/agent/reputation/AgentReputationClient';
import AgentVerificationsClient from '@/app/dashboard/agent/verifications/AgentVerificationsClient';
import AgentInvoicesClient from '@/app/dashboard/agent/invoices/AgentInvoicesClient';
import AgentPaymentsClient from '@/app/dashboard/agent/payments/AgentPaymentsClient';
import type { AgentFinanceSummary } from '@/lib/agent-finance-data';

const route = vi.hoisted(() => ({ pathname: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

const summary: AgentFinanceSummary = {
  walletBalance: 0,
  walletLocked: false,
  totalInflows: 0,
  totalOutflows: 0,
  pendingEscrow: 0,
  escrowCount: 0,
  settledCount: 0,
  totalVolume: 0,
  transactionCount: 0,
  walletTransactionCount: 0,
  commissionEntitled: 0,
  commissionReleased: 0,
  commissionHeld: 0,
  commissionCount: 0,
  invoiceTotal: 0,
  invoicePaid: 0,
  invoiceOutstanding: 0,
  invoiceCount: 0,
  agreementCount: 0,
  propertyCount: 0,
  arrearsTotal: 0,
  arrearsCount: 0,
};

describe('Agent finance and account pages', () => {
  it.each([
    'commissions',
    'commission-ledger',
    'withdrawals',
    'invoices',
    'statements',
    'payments',
    'profile',
    'verifications',
    'reputation',
  ])('marks the current tab for %s', (slug) => {
    route.pathname = '/dashboard/agent/' + slug;
    const html = renderToStaticMarkup(<AgentWorkspaceNavigation userRole="agent" />);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    const active = html.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0];
    expect(active).toContain(`href="${route.pathname}"`);
  });

  it('offers the available next step when identity is under review', () => {
    const html = renderToStaticMarkup(
      <AgentVerificationsClient
        licenses={[]}
        identityAttempt={{
          status: 'pending',
          startedAt: '2026-10-11',
          completedAt: null,
          failureReason: null,
        }}
      />,
    );
    expect(html).toContain('Under review');
    expect(html).toContain('Submit license');
    expect(html).toContain('0 of 5 stages complete');
  });

  it('keeps review feedback visible and avoids an unavailable office action', () => {
    const html = renderToStaticMarkup(
      <AgentVerificationsClient
        licenses={[
          {
            id: 'a',
            licenseType: 'Test',
            submittedAt: '2026-10-12',
            status: 'rejected',
            referenceId: null,
            reviewerNotes: 'Please upload both pages.',
          },
        ]}
        identityAttempt={{
          status: 'verified',
          startedAt: '2026-10-11',
          completedAt: '2026-10-12',
          failureReason: null,
        }}
      />,
    );
    expect(html).toContain('Please upload both pages.');
    expect(html).toContain('1 of 5 stages complete');
    expect(html).toContain('aria-valuenow="20"');
    expect(html).not.toContain('href="/dashboard/agent/verifications/office"');
  });

  it('calculates the average and distribution from supplied reviews', () => {
    const html = renderToStaticMarkup(
      <AgentReputationClient
        initialReviews={[4, 5].map((rating) => ({
          id: String(rating),
          rating,
          author: 'Ayo',
          date: '2026-11-14',
          comment: 'Very helpful',
        }))}
      />,
    );
    expect(html).toContain('4.5');
    expect(html).toContain('5 stars, 1 review');
    expect(html).toContain('width:50%');
    expect(html).toContain('Sort reviews');
  });

  it('counts a past-due sent invoice in the same group as its row label', () => {
    const html = renderToStaticMarkup(
      <AgentInvoicesClient
        summary={{ ...summary, invoiceTotal: 1200, invoiceCount: 1, invoiceOutstanding: 1200 }}
        invoices={[
          {
            id: 'invoice-1',
            invoiceNumber: 'INV-1',
            type: 'rent',
            amount: 1200,
            status: 'sent',
            createdAt: '2025-01-01',
            dueDate: '2025-02-01',
            paidAt: null,
            notes: null,
            pdfUrl: null,
            tenantName: 'Ada',
            landlordName: null,
            listingTitle: 'Palm Court',
          },
        ]}
      />,
    );
    expect(html).toContain('1 overdue · 0 awaiting payment');
    expect(html).toContain('data-label="Amount (NGN)"');
  });

  it('keeps empty finance screens free of redundant filters and unsupported actions', () => {
    const invoices = renderToStaticMarkup(<AgentInvoicesClient invoices={[]} summary={summary} />);
    const payments = renderToStaticMarkup(
      <AgentPaymentsClient summary={summary} properties={[]} platformTxns={[]} walletTxns={[]} />,
    );
    expect(invoices).toContain('No invoices yet');
    expect(payments).toContain('No payments yet');
    expect(invoices + payments).not.toMatch(/type="search"|Issue New Demand|Record Payment/);
  });
});
