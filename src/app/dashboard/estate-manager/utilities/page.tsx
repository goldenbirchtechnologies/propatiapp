'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Zap, Plus, FileText, CheckCircle, AlarmClock, Send, ArrowRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { StatusPill, formatDate } from '@/components/estate-portfolio/primitives';
import {
  base,
  Workspace,
  Summary,
  Panel,
  Filter,
  Empty,
  NoResults,
  Loading,
  LoadError,
  SearchField,
} from '@/components/estate-tenancy/Workspace';

interface Unit {
  id: string;
  unitNumber: string;
  buildingName: string | null;
  building?: { name: string } | null;
  organization: { name: string };
}
interface Allocation {
  id: string;
  type: string;
  amount: number | string;
  currency: string;
  billingPeriod: string;
  dueDate: string;
  status: string;
  unit: Unit;
}

const utilityTypes: Record<string, string> = {
  electricity: 'Electricity',
  water: 'Water',
  waste: 'Waste',
  security: 'Security',
  other: 'Other',
};
const statuses: Record<string, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'Cancelled',
};

function unitName(unit: Unit) {
  return [unit.building?.name || unit.buildingName, unit.organization.name].filter(Boolean).join(' · ');
}

function AllocationForm({ onSave, onClose }: { onSave: () => void; onClose: () => void }) {
  const copyText = useTranslations();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const units = useQuery<Unit[]>({
    queryKey: ['utilities', 'unit-options'],
    queryFn: async () => {
      const response = await fetch('/api/utilities?view=units');
      if (!response.ok) throw new Error(copyText('workflow.unitsFailed'));
      return (await response.json()).units;
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/utilities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unitId: form.get('unitId'),
          type: form.get('type'),
          amount: Number(form.get('amount')),
          currency: 'NGN',
          reading: form.get('reading') ? Number(form.get('reading')) : undefined,
          billingPeriod: form.get('billingPeriod'),
          dueDate: form.get('dueDate'),
        }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(
          typeof result.error === 'string' ? result.error : 'Check the allocation details and try again.'
        );
      }
      onSave();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the allocation.');
      setSaving(false);
    }
  }

  if (units.isPending) return <p role="status">Loading units…</p>;
  if (units.isError) return <LoadError message={copyText('workspace.couldNotLoadUnits')} retry={units.refetch} />;
  if (!units.data.length)
    return (
      <div>
        <p className="mb-5">Add a unit to your portfolio before recording a utility charge.</p>
        <Button asChild>
          <Link href={base + '/portfolio?tab=units&addUnit=1'}>
            {copyText('common.addUnit')}
            <ArrowRight />
          </Link>
        </Button>
      </div>
    );
  const selectClass =
    'block h-10 w-full min-w-0 text-ellipsis rounded-lg border bg-background pl-3 pr-10 text-sm font-normal';
  return (
    <form
      onSubmit={submit}
      className="grid min-w-0 gap-4 sm:grid-cols-2 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2 [&_label]:font-medium [&_input]:h-10"
    >
      <label className="sm:col-span-2">
        {copyText('common.unit')}
        <select name="unitId" required className={selectClass} defaultValue="">
          <option value="" disabled>
            Select a unit
          </option>
          {units.data.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.unitNumber} · {unitName(unit)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {copyText('operations.utilityType')}
        <select name="type" className={selectClass}>
          {Object.entries(utilityTypes).map(([type, label]) => (
            <option key={type} value={type}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Reading (optional)
        <Input name="reading" type="number" min="0" step="0.01" placeholder="0.00" />
      </label>
      <label className="sm:col-span-2">
        {copyText('workspace.amountNaira')}
        <Input name="amount" required type="number" min="0" step="0.01" placeholder="0.00" />
      </label>
      <label>
        {copyText('workspace.billingPeriod')}
        <Input name="billingPeriod" required minLength={4} maxLength={20} placeholder="YYYY-MM" />
      </label>
      <label>
        {copyText('common.dueDate')}
        <Input name="dueDate" type="date" required />
      </label>
      {error && (
        <p role="alert" className="text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <DialogFooter className="mt-2 sm:col-span-2">
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
          {copyText('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? copyText('common.saving') : 'Create allocation'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function UtilitiesPage() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const { toast } = useToast();
  const records = useQuery<Allocation[]>({
    queryKey: ['utilities', 'allocations'],
    queryFn: async () => {
      const response = await fetch('/api/utilities');
      if (!response.ok) throw new Error('Failed to load utility allocations.');
      return (await response.json()).allocations;
    },
  });
  function reset() {
    setStatus('all');
    setType('all');
    setQuery('');
  }
  function onSave() {
    setOpen(false);
    reset();
    void records.refetch();
    toast({ title: 'Utility allocation created' });
  }
  if (records.isPending) return <Loading />;
  if (records.isError)
    return <LoadError message="Could not load utility allocations." retry={records.refetch} />;
  const allocations = records.data;
  const filtered = allocations.filter(
    (a) =>
      (status === 'all' || a.status === status) &&
      (type === 'all' || a.type === type) &&
      [a.unit.unitNumber, unitName(a.unit)].some((v) =>
        v.toLowerCase().includes(query.toLowerCase().trim())
      )
  );
  function scope(key: string) {
    return {
      value: key === 'all' ? allocations.length : allocations.filter((a) => a.status === key).length,
      selected: status === key,
      onClick: () => setStatus(key),
    };
  }
  return (
    <Workspace
      title={copyText('sections.utilityAllocations')}
      description="Assign charges to units and track payment by billing period."
      actions={
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus />
              Add allocation
            </Button>
          </DialogTrigger>
          <DialogContent className="grid-cols-[minmax(0,1fr)]">
            <DialogHeader>
              <DialogTitle>Add utility allocation</DialogTitle>
              <DialogDescription>Record a utility charge for one unit.</DialogDescription>
            </DialogHeader>
            <AllocationForm onSave={onSave} onClose={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      }
    >
      <Summary
        items={[
          { label: 'All allocations', icon: FileText, ...scope('all') },
          { label: 'Sent', icon: Send, tone: 'blue', ...scope('sent') },
          { label: 'Paid', icon: CheckCircle, ...scope('paid') },
          { label: 'Overdue', icon: AlarmClock, tone: 'red', ...scope('overdue') },
        ]}
      />
      <Panel
        title="Allocations"
        count={filtered.length}
        tools={
          <>
            <SearchField placeholder="Search by unit or building" value={query} onChange={setQuery} />
            <Filter label={copyText('common.paymentStatus')} value={status} onChange={setStatus}>
              <option value="all">{copyText('common.allStatuses')}</option>
              {Object.entries(statuses).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </Filter>
            <Filter label={copyText('operations.utilityType')} value={type} onChange={setType}>
              <option value="all">{copyText('common.allTypes')}</option>
              {Object.entries(utilityTypes).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </Filter>
          </>
        }
      >
        {!filtered.length ? (
          status !== 'all' || type !== 'all' || query ? (
            <NoResults reset={reset} />
          ) : (
            <Empty
              icon={Zap}
              title="No utility allocations yet"
              description="Add a charge for electricity, water, waste or security to start tracking payments."
            >
              <Button variant="outline" onClick={() => setOpen(true)}>
                <Plus />
                Add first allocation
              </Button>
            </Empty>
          )
        ) : (
          <table className="em-table">
            <thead>
              <tr>
                <th>{copyText('common.unit')}</th>
                <th>Utility</th>
                <th>{copyText('workspace.billingPeriod')}</th>
                <th>{copyText('common.dueDate')}</th>
                <th>{copyText('common.status')}</th>
                <th>{copyText('common.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.unit.unitNumber}
                    <small>{unitName(a.unit)}</small>
                  </td>
                  <td data-label="Utility">{utilityTypes[a.type] || a.type}</td>
                  <td data-label="Billing period">{a.billingPeriod}</td>
                  <td data-label="Due date">{formatDate(a.dueDate)}</td>
                  <td data-label="Status">
                    <StatusPill
                      value={a.status}
                      tone={
                        a.status === 'paid'
                          ? 'success'
                          : a.status === 'overdue'
                            ? 'danger'
                            : a.status === 'sent'
                              ? 'info'
                              : 'neutral'
                      }
                    />
                  </td>
                  <td data-label="Amount" className="font-bold">
                    {Number(a.amount).toLocaleString(regionTag, {
                      style: 'currency',
                      currency: a.currency || 'NGN',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </Workspace>
  );
}
