'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ClipboardList, Coins, FileText, Receipt, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MaintenanceSectionFrame, { Metric, Period, Empty } from '../MaintenanceSectionFrame';

type Expense = {
  id: string;
  reference: string;
  title: string;
  status: string;
  updatedAt: string;
  estimatedCost: string | number | null;
  approvedBudget: string | number | null;
  actualLabourCost: string | number | null;
  materialCost: string | number | null;
  additionalCosts: string | number | null;
  finalCost: string | number | null;
  invoiceReference: string | null;
  ticket: {
    id: string;
    reference: string | null;
    title: string;
    listing: { title: string } | null;
    space: { property: { name: string } } | null;
    unit: { unitNumber: string } | null;
  };
};

export default function ExpensesWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [period, setPeriod] = useState('90');
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('period');
    if (requested && ['30', '90', '365'].includes(requested)) setPeriod(requested);
  }, []);
  const from = period === 'all' ? '' : new Date(Date.now() - Number(period) * 86_400_000).toISOString();
  const query = new URLSearchParams();
  if (from) query.set('from', from);
  const dataQuery = useQuery({
    queryKey: ['maintenance-expenses', period],
    queryFn: async () => {
      const response = await fetch(`/api/maintenance/expenses?${query.toString()}`, { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Expenses could not be loaded');
      return json as {
        data: Expense[];
        summary: { records: number; finalCostTotal: number; invoicesReferenced: number };
      };
    },
  });
  const data = dataQuery.data;
  return (
    <MaintenanceSectionFrame
      title={copyText('common.expenses')}
      description="Review repair costs and invoices by the date each work order was updated."
      actions={<Period value={period} onChange={setPeriod} allowAll />}
    >
      {data && (
        <section className="mm-stats mm-three" aria-label="Cost overview">
          <Metric
            icon={Coins}
            label="Recorded final costs"
            value={'₦' + data.summary.finalCostTotal.toLocaleString(regionTag)}
          />
          <Metric
            icon={ClipboardList}
            tone="blue"
            label="Work orders with costs"
            value={data.summary.records}
          />
          <Metric icon={FileText} label="Invoice references" value={data.summary.invoicesReferenced} />
        </section>
      )}
      <section className="mm-panel">
        <header className="mm-head">
          <h2>Cost breakdown</h2>
          <span className="text-xs text-muted-foreground">
            Invoice references alone don’t confirm payment.
          </span>
        </header>
        {dataQuery.isError ? (
          <div role="alert" className="p-4 text-sm text-rose-800">
            {dataQuery.error.message}
            <Button size="sm" variant="outline" className="ml-2" onClick={() => dataQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {copyText('common.retry')}
            </Button>
          </div>
        ) : dataQuery.isLoading ? (
          <div className="h-40 animate-pulse bg-zinc-100 dark:bg-zinc-800" />
        ) : data?.data.length ? (
          <div className="overflow-x-auto">
            <table className="mm-table">
              <thead className="bg-zinc-50 text-[10px] uppercase tracking-wide text-muted-foreground dark:bg-zinc-950/50">
                <tr>
                  <th className="px-4 py-3">Repair</th>
                  <th className="px-4 py-3">{copyText('common.property')}</th>
                  <th className="px-4 py-3">Estimated</th>
                  <th className="px-4 py-3">Labour</th>
                  <th className="px-4 py-3">Materials</th>
                  <th className="px-4 py-3">Additional</th>
                  <th className="px-4 py-3">Final / invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {data.data.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Repair" className="px-4 py-3">
                      <Link
                        href={`/dashboard/estate-manager/maintenance/${item.ticket.id}`}
                        className="font-medium hover:text-primary"
                      >
                        {item.title}
                      </Link>
                      <p className="font-mono text-[10px] text-muted-foreground">{item.reference}</p>
                    </td>
                    <td data-label="Property" className="px-4 py-3 text-xs">
                      {item.ticket.space?.property.name ?? item.ticket.listing?.title ?? copyText('common.property')}
                      {item.ticket.unit?.unitNumber ? ` · ${item.ticket.unit.unitNumber}` : ''}
                    </td>
                    <td data-label="Estimated" className="px-4 py-3 text-xs">
                      {item.estimatedCost == null
                        ? '—'
                        : `₦${Number(item.estimatedCost).toLocaleString(regionTag)}`}
                    </td>
                    <td data-label="Labour" className="px-4 py-3 text-xs">
                      {item.actualLabourCost == null
                        ? '—'
                        : `₦${Number(item.actualLabourCost).toLocaleString(regionTag)}`}
                    </td>
                    <td data-label="Materials" className="px-4 py-3 text-xs">
                      {item.materialCost == null
                        ? '—'
                        : `₦${Number(item.materialCost).toLocaleString(regionTag)}`}
                    </td>
                    <td data-label="Additional" className="px-4 py-3 text-xs">
                      {item.additionalCosts == null
                        ? '—'
                        : `₦${Number(item.additionalCosts).toLocaleString(regionTag)}`}
                    </td>
                    <td data-label="Final / invoice" className="px-4 py-3 text-xs font-medium">
                      {item.finalCost == null
                        ? copyText('common.notRecorded')
                        : `₦${Number(item.finalCost).toLocaleString(regionTag)}`}
                      {item.invoiceReference && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-normal text-muted-foreground">
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          {item.invoiceReference}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            icon={Receipt}
            title="No costs recorded for this period"
            description="Record labour, materials or a final cost on a work order to see it here."
          >
            <Link className="mm-link" href="/dashboard/estate-manager/maintenance/work-orders">
              View work orders <ArrowRight size={15} aria-hidden />
            </Link>
          </Empty>
        )}
      </section>
    </MaintenanceSectionFrame>
  );
}
