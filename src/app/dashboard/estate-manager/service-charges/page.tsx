'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Receipt, Plus, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { useToast } from '@/hooks/use-toast';
import { base, Empty, Failure, Heading, Loading, Metric, money, SearchBox } from '../_finance/ui';

interface ServiceChargeItem {
  id: string;
  period: string;
  amount: number;
  currency: string;
  dueDate: string;
  status: string;
  description?: string;
  listing: { title: string; address: string };
  organization: { name: string };
}

type Listing = { id: string; title: string; address?: string };

function ChargeForm({ onSave }: { onSave: () => void }) {
  const copyText = useTranslations();

  const { organizations, organization } = useActiveOrganization();
  const [org, setOrg] = useState(organization?.id ?? organizations[0]?.id ?? '');
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!org) return;
    const controller = new AbortController();
    setError('');
    setListings(null);
    async function load() {
      const rows: Listing[] = [];
      let page = 1;
      while (!controller.signal.aborted) {
        const res = await fetch('/api/orgs/' + org + '/listings?sort=name&limit=100&page=' + page, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const json = await res.json();
        rows.push(...json.data.map((row: { listing: Listing }) => row.listing));
        if (page++ >= json.pagination.totalPages) break;
      }
      if (!controller.signal.aborted) setListings(rows);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError(copyText('operations.couldNotLoadListings'));
    });
    return () => controller.abort();
  }, [org, retry]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const payload = {
      listingId: formData.get('listingId') as string,
      organizationId: formData.get('organizationId') as string,
      period: formData.get('period') as string,
      amount: parseFloat(formData.get('amount') as string),
      currency: (formData.get('currency') as string) || 'NGN',
      dueDate: formData.get('dueDate') as string,
      description: formData.get('description') as string,
    };

    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/service-charges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create');
      }

      onSave();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the charge.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={handleCreate}>
      <label className="ef-wide">
        {copyText('common.estate')}
        <select
          required
          name="organizationId"
          value={org}
          onChange={(e) => {
            setOrg(e.target.value);
            setListings(null);
          }}
        >
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      <label className="ef-wide">
        {copyText('common.listing')}
        <select key={org} required name="listingId" defaultValue="" disabled={!listings?.length}>
          <option value="" disabled>
            {!org
              ? 'Select an estate'
              : !listings
                ? 'Loading listings…'
                : listings.length
                  ? 'Choose a listing'
                  : 'No listings in this estate'}
          </option>
          {listings?.map((l) => (
            <option value={l.id} key={l.id}>
              {l.title} {l.address ? ' · ' + l.address : ''}
            </option>
          ))}
        </select>
      </label>
      <label>
        {copyText('workspace.billingPeriod')}
        <input name="period" required minLength={4} maxLength={20} placeholder="e.g. 2026-Q4" />
      </label>
      <label>
        {copyText('workspace.amountNaira')}
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step=".01"
          name="amount"
          required
          placeholder="0.00"
        />
      </label>
      <label className="ef-wide">
        {copyText('common.dueDate')}
        <input name="dueDate" type="date" required />
      </label>
      <label className="ef-wide">
        Description (optional)
        <textarea
          name="description"
          rows={2}
          maxLength={1000}
          placeholder="What does this charge cover?"
        />
      </label>
      {error && (
        <div className="ef-wide" role="alert">
          {error}{' '}
          {!listings && (
            <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>
              {copyText('common.retry')}
            </button>
          )}
        </div>
      )}
      {(!org || listings?.length === 0) && (
        <Link
          className="ef-wide underline"
          href={base + (!org ? '/organizations' : '/portfolio?tab=listings')}
        >
          {!org ? 'Manage organizations' : 'Manage listings'}
        </Link>
      )}
      <div className="ef-actions ef-wide">
        <DialogClose asChild>
          <button className="ef-btn" type="button">
            {copyText('common.cancel')}
          </button>
        </DialogClose>
        <button className="ef-btn ef-primary" disabled={saving || !listings?.length}>
          {saving ? copyText('common.saving') : 'Create charge'}
        </button>
      </div>
    </form>
  );
}
export default function ServiceChargesPage() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [charges, setCharges] = useState<ServiceChargeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [error, setError] = useState(false);
  async function fetchCharges() {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch('/api/service-charges', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      setCharges((await res.json()).charges);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    fetchCharges();
  }, []);
  const filtered = charges.filter(
    (c) =>
      (statusFilter === 'all' || c.status === statusFilter) &&
      [c.listing?.title, c.period, c.organization?.name, c.description]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const count = (status: string) => charges.filter((c) => c.status === status).length;
  return (
    <div className="ef">
      <Heading
        title={copyText('common.serviceCharges')}
        description="Set charges for managed properties and track their due dates."
      >
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <button className="ef-btn ef-primary">
              <Plus />
              Add service charge
            </button>
          </DialogTrigger>
          <DialogContent className="ef-dialog">
            <DialogHeader>
              <DialogTitle>Add service charge</DialogTitle>
              <DialogDescription>
                Choose a property and enter the billing details.
              </DialogDescription>
            </DialogHeader>
            <ChargeForm
              onSave={() => {
                setIsCreateDialogOpen(false);
                toast({ title: 'Service charge created' });
                fetchCharges();
              }}
            />
          </DialogContent>
        </Dialog>
      </Heading>
      {loading ? (
        <Loading />
      ) : error ? (
        <Failure message="Could not load service charges." retry={fetchCharges} />
      ) : (
        <>
          <section className="ef-metrics" aria-label="Service charge counts">
            <Metric icon={Receipt} label="All charges" value={charges.length} />
            <Metric icon={CheckCircle2} label={copyText('common.paid')} value={count('paid')} />
            <Metric icon={Clock} label={copyText('common.sent')} value={count('sent')} tone="warning" />
            <Metric icon={AlertTriangle} label={copyText('common.overdue')} value={count('overdue')} tone="bad" />
          </section>
          <section className="ef-panel">
            <div className="ef-tools">
              <SearchBox
                value={query}
                onChange={setQuery}
                placeholder="Search listing, estate or period"
              />
              <select
                value={statusFilter}
                aria-label="Charge status"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">{copyText('common.allStatuses')}</option>
                {['draft', 'sent', 'paid', 'overdue', 'cancelled'].map((status) => (
                  <option key={status} value={status}>
                    {status[0].toUpperCase() + status.slice(1)} ({count(status)})
                  </option>
                ))}
              </select>
            </div>
            {filtered.length === 0 ? (
              <Empty
                icon={Receipt}
                title="No service charges yet"
                reset={
                  charges.length
                    ? () => {
                        setQuery('');
                        setStatusFilter('all');
                      }
                    : undefined
                }
              >
                <p>
                  Add a charge to track the amount, billing period and payment status for a listing.
                </p>
                <button className="ef-btn" onClick={() => setIsCreateDialogOpen(true)}>
                  <Plus />
                  Create first charge
                </button>
              </Empty>
            ) : (
              <div className="ef-scroll">
                <table data-records="" className="min-w-[720px]">
                  <thead>
                    <tr>
                      <th>{copyText('common.listing')}</th>
                      <th>{copyText('common.period')}</th>
                      <th>{copyText('common.amount')}</th>
                      <th>{copyText('common.dueDate')}</th>
                      <th>{copyText('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((c) => (
                      <tr key={c.id}>
                        <td data-label="Listing">
                          <b>{c.listing?.title}</b>
                          <small>{c.listing?.address}</small>
                        </td>
                        <td data-label="Period">{c.period}</td>
                        <td data-label="Amount">{money(Number(c.amount), c.currency)}</td>
                        <td data-label="Due date">
                          {new Date(c.dueDate).toLocaleDateString(regionTag, { dateStyle: 'medium' })}
                        </td>
                        <td data-label="Status">
                          <span className="ef-status" data-status={c.status}>
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
