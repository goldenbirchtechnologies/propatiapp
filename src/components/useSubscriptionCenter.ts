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

const tenantPaymentMessages: Record<string, string> = {
  paid: 'Payment confirmed.',
  pending: 'Your payment is still pending. Check again before paying.',
  review: 'Your payment needs manual review.',
  failed: 'Payment failed. If you were charged, contact support before trying again.',
};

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
export function useSubscriptionCenter(view?: 'tenant') {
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
    selectedAnnual ??
    ((query.data?.role === 'landlord' ||
      query.data?.role === 'agent' ||
      query.data?.role === 'estate_manager') &&
      query.data.account?.cadence === 'annual');
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastAction, setLastAction] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'success' | 'warning' | 'error'>('success');
  const [order, setOrder] = useState<Quote | null>(null);
  const run = useCallback(
    async (action: string, payload: object = {}, successMessage = 'Changes saved.') => {
      setBusy(true);
      setLastAction(action);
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
        if (view !== 'tenant' || (action !== 'save' && action !== 'remove')) setOrder(null);
        setNoticeKind(
          result.status === 'failed'
            ? 'error'
            : result.status === 'pending' || result.status === 'review'
              ? 'warning'
              : 'success',
        );
        if (view === 'tenant' && action === 'verify') {
          const message = tenantPaymentMessages[result.status];
          if (!message) setNoticeKind('error');
          setNotice(message || 'We couldn’t confirm your payment. Check its status before trying again.');
        } else {
          setNotice(result.status ? 'Payment status · ' + result.status + '.' : successMessage);
        }
        await client.invalidateQueries({ queryKey: ['my-billing'] });
        if (view === 'tenant') return true;
      } catch (e) {
        setNoticeKind('error');
        setNotice(e instanceof Error ? e.message : 'Please try again.');
        // A checkout can open before its response reaches the browser.
        if (view === 'tenant' && action === 'checkout') {
          setOrder(null);
          await client.invalidateQueries({ queryKey: ['my-billing'] });
        }
      } finally {
        setBusy(false);
      }
    },
    [client, view],
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const reference = params.get('reference');
    const plan = params.get('plan');
    const cadence = params.get('cadence');
    if (view === 'tenant') {
      if (reference !== null) {
        window.history.replaceState(window.history.state, '', location.pathname);
        if (reference.startsWith('PBILL-') && reference.length <= 150) {
          void run('verify', { reference });
        } else {
          setNoticeKind('error');
          setNotice('Invalid payment reference. Check your payment status before trying again.');
        }
      } else if (plan === 'TENANT_VERIFIED') {
        window.history.replaceState(window.history.state, '', location.pathname);
        void run('quote', { plan, cadence: 'once' });
      }
      return;
    }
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
  }, [run, view]);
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
    lastAction,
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
