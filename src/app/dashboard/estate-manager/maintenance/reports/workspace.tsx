'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Clock3, RefreshCw, Wrench, ArrowRight, TimerOff, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MaintenanceSectionFrame, { Empty, Metric, Period } from '../MaintenanceSectionFrame';

type Report = {
  period: { from: string; to: string };
  requestVolume: number;
  averageResolutionHours: number | null;
  overdueRequests: number;
  byCategory: { category: string; count: number }[];
  byPriority: { priority: string; count: number }[];
  byStatus: { status: string; count: number }[];
  workOrders: {
    total: number;
    active: number;
    completed: number;
    estimatedTotal: number;
    finalCostTotal: number;
  };
};

export default function MaintenanceReportsWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [period, setPeriod] = useState('90');
  const [breakdown, setBreakdown] = useState<'Category' | 'Status' | 'Priority'>('Category');
  const query = useQuery({
    queryKey: ['maintenance-reports', period],
    queryFn: async () => {
      const response = await fetch(
        '/api/maintenance/reports?from=' +
          encodeURIComponent(new Date(Date.now() - Number(period) * 86_400_000).toISOString()),
        { cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Maintenance report could not be loaded');
      return json.data as Report;
    },
  });
  const report = query.data;
  const labels: Record<string, string> = {
    medium: 'Routine',
    open: 'New',
    resolved: 'Awaiting verification',
  };
  const rows = report
    ? (breakdown === 'Category'
        ? report.byCategory.map((r) => ({ name: r.category, count: r.count }))
        : breakdown === 'Priority'
          ? report.byPriority.map((r) => ({ name: r.priority, count: r.count }))
          : report.byStatus.map((r) => ({ name: r.status, count: r.count }))
      ).sort((a, b) => b.count - a.count)
    : [];
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const orders = report?.workOrders;
  return (
    <MaintenanceSectionFrame
      title={copyText('navigation.reports')}
      description="Review requests and work orders created during the selected period."
      actions={<Period value={period} onChange={setPeriod} />}
    >
      {query.isError ? (
        <div role="alert" className="mm-failure">
          {query.error.message}
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            <RefreshCw aria-hidden />
            {copyText('common.retry')}
          </Button>
        </div>
      ) : query.isLoading ? (
        <div className="h-56 animate-pulse rounded-lg bg-muted" />
      ) : report && orders ? (
        <>
          <section className="mm-stats" aria-label="Maintenance activity">
            <Metric icon={Wrench} label={copyText('navigation.requests')} value={report.requestVolume} />
            <Metric
              icon={Clock3}
              label="Avg. resolution"
              tone="blue"
              value={report.averageResolutionHours == null ? '—' : report.averageResolutionHours + ' hr'}
            >
              {report.averageResolutionHours == null ? 'No resolved requests' : 'Per resolved request'}
            </Metric>
            <Metric icon={TimerOff} label={copyText('common.overdue')} tone="red" value={report.overdueRequests} />
            <Metric icon={ClipboardList} label="Work orders" value={orders.total}>
              {orders.completed} completed · {orders.active} active
            </Metric>
          </section>
          <div className="mm-split">
            <section className="mm-panel">
              <header className="mm-head">
                <h2>Request breakdown</h2>
                <div className="mm-switch" role="group" aria-label="Group requests by">
                  {(['Category', 'Status', 'Priority'] as const).map((key) => (
                    <button key={key} onClick={() => setBreakdown(key)} aria-pressed={breakdown === key}>
                      {key}
                    </button>
                  ))}
                </div>
              </header>
              {rows.length ? (
                <ul className="mm-bars">
                  {rows.map(({ name, count }) => (
                    <li key={name}>
                      <span>{labels[name] ?? name.replaceAll('_', ' ')}</span>
                      <strong>{count}</strong>
                      <progress aria-label={name} value={count} max={total} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty
                  icon={BarChart3}
                  title="No requests this period"
                  description="The breakdown will appear here when you have requests in this period."
                />
              )}
            </section>
            <section className="mm-panel">
              <header className="mm-head">
                <h2>Work order costs</h2>
              </header>
              <dl className="mm-costs">
                <div>
                  <dt>Estimated costs</dt>
                  <dd>₦{orders.estimatedTotal.toLocaleString(regionTag)}</dd>
                </div>
                <div>
                  <dt>Recorded final costs</dt>
                  <dd>₦{orders.finalCostTotal.toLocaleString(regionTag)}</dd>
                </div>
              </dl>
              <footer className="mm-note">
                <p>Check payment records to confirm whether these costs have been paid.</p>
                <Link
                  className="mm-link"
                  href={'/dashboard/estate-manager/maintenance/expenses?period=' + period}
                >
                  View expenses <ArrowRight size={15} aria-hidden />
                </Link>
              </footer>
            </section>
          </div>
        </>
      ) : null}
    </MaintenanceSectionFrame>
  );
}
