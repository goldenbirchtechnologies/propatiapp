'use client';
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { plans } from '@/lib/plans';

export type Bill = {
  reference: string;
  plan: string;
  cadence: string;
  amount: number;
  vat: number;
  status: string;
  createdAt: string;
  start: string;
  end: string;
};
export type Account = {
  role: string;
  current: string;
  counts: Record<string, number>;
  account: null | {
    plan: string;
    cadence: string;
    start: string;
    end: string;
    autoRenew: boolean;
    canSchedule: boolean;
    nextPlan: string | null;
    nextCadence: string | null;
  };
  pending: null | { reference: string; checkout: string | null };
  invoices: Bill[];
  targets: { id: string; title: string }[];
  searches: { id: string; url: string; name: string }[];
  totals?: { plan: string; _sum: { amount: number; vat: number }; _count: number }[];
};
export type Quote = Pick<Bill, 'plan' | 'cadence' | 'start' | 'end' | 'amount' | 'vat'> & {
  revision: number;
};
export const date = (d: string) => new Date(d).toLocaleDateString('en-NG', { dateStyle: 'medium' });

async function api(payload?: object) {
  const r = await fetch(
    '/api/subscriptions',
    payload
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      : { cache: 'no-store' },
  );
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Unable to load billing.');
  return data;
}
export function useSubscriptionCenter() {
  const client = useQueryClient();
  const { userId } = useAuth();
  const query = useQuery<Account>({
    queryKey: ['my-billing', userId],
    queryFn: () => api(),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) => (q.state.data?.pending ? 15000 : false),
  });
  const [selectedAnnual, setAnnual] = useState<boolean>();
  const annual =
    selectedAnnual ?? (query.data?.role === 'landlord' && query.data.account?.cadence === 'annual');
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'success' | 'warning' | 'error'>('success');
  const [order, setOrder] = useState<Quote | null>(null);
  const run = useCallback(
    async (action: string, payload: object = {}) => {
      setBusy(true);
      setNotice('');
      try {
        const result = await api({ action, ...payload });
        if (result.url) {
          window.location.assign(result.url);
          return;
        }
        if (action === 'quote') {
          setAuto(false);
          setOrder(result);
          return;
        }
        setOrder(null);
        setNoticeKind(
          result.status === 'failed'
            ? 'error'
            : result.status === 'pending' || result.status === 'review'
              ? 'warning'
              : 'success',
        );
        setNotice(result.status ? 'Payment status · ' + result.status + '.' : 'Changes saved.');
        await client.invalidateQueries({ queryKey: ['my-billing'] });
      } catch (e) {
        setNoticeKind('error');
        setNotice(e instanceof Error ? e.message : 'Please try again.');
      } finally {
        setBusy(false);
      }
    },
    [client],
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const reference = params.get('reference');
    const plan = params.get('plan');
    const cadence = params.get('cadence');
    if (
      !reference &&
      plan &&
      Object.prototype.hasOwnProperty.call(plans, plan) &&
      plans[plan].monthly
    ) {
      setAnnual(cadence === 'annual');
      void run('quote', { plan, cadence });
    }
    if (reference?.startsWith('PBILL-')) {
      window.history.replaceState(window.history.state, '', location.pathname);
      void run('verify', { reference });
    }
  }, [run]);
  const checkout = () =>
    order &&
    run('checkout', {
      plan: order.plan,
      cadence: order.cadence,
      revision: order.revision,
      maximum: order.amount + order.vat,
      auto,
    });
  return {
    query,
    annual,
    setAnnual,
    auto,
    setAuto,
    busy,
    notice,
    noticeKind,
    setNotice,
    order,
    setOrder,
    run,
    checkout,
  };
}

export type BillingControls = ReturnType<typeof useSubscriptionCenter>;
