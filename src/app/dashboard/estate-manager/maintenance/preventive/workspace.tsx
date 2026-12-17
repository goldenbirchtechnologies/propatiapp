'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Pause, Play, Plus, RefreshCw, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useMaintenanceOptions } from '../useMaintenanceOptions';
import MaintenanceSectionFrame, { Editor, Empty } from '../MaintenanceSectionFrame';

type Contractor = { id: string; orgId: string; businessName: string; verifiedAt: string | null };
type Schedule = {
  id: string;
  orgId: string;
  listingId: string;
  location: string;
  assetName: string;
  category: string;
  task: string;
  frequency: string;
  intervalMonths: number;
  lastServicedAt: string | null;
  lastGeneratedAt: string | null;
  nextDueAt: string;
  estimatedBudget: string | number | null;
  active: boolean;
  due: boolean;
  contractor: { businessName: string; verifiedAt: string | null } | null;
  workOrders: { id: string; reference: string; ticketId: string; status: string }[];
};
const control = 'h-9 rounded-md border border-input bg-white px-3 text-sm dark:bg-zinc-900';

export default function PreventiveWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const qc = useQueryClient();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [location, setLocation] = useState('');
  const [asset, setAsset] = useState('');
  const [category, setCategory] = useState('other');
  const [task, setTask] = useState('');
  const [frequency, setFrequency] = useState('quarterly');
  const [intervalMonths, setIntervalMonths] = useState('1');
  const [nextDueAt, setNextDueAt] = useState('');
  const [budget, setBudget] = useState('');
  const [contractorId, setContractorId] = useState('');
  const options = useMaintenanceOptions();
  const schedules = useQuery({
    queryKey: ['maintenance-schedules'],
    queryFn: async () => {
      const response = await fetch('/api/maintenance/schedules', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Schedules could not be loaded');
      return json.data as Schedule[];
    },
  });
  const contractors = useQuery({
    queryKey: ['maintenance-contractors'],
    queryFn: async () => {
      const response = await fetch('/api/maintenance/contractors', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Contractors could not be loaded');
      return json.data as Contractor[];
    },
  });
  const selectedProperty = options.data?.properties.find((item) => item.id === propertyId);
  const selectedOrg = options.data?.organisations.find((item) => item.id === selectedProperty?.orgId);
  const availableContractors =
    contractors.data?.filter((item) => item.orgId === selectedProperty?.orgId && item.verifiedAt) ?? [];

  const saveSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedProperty || !selectedOrg) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/maintenance/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: selectedOrg.id,
          listingId: selectedProperty.id,
          location: location.trim() || 'Property',
          assetName: asset.trim(),
          category,
          task: task.trim(),
          frequency,
          intervalMonths: Number(intervalMonths),
          nextDueAt: new Date(nextDueAt).toISOString(),
          estimatedBudget: budget ? Number(budget) : null,
          contractorId: contractorId || null,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Schedule could not be saved');
      await qc.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      setShowForm(false);
      setAsset('');
      setTask('');
      setLocation('');
      setBudget('');
      setContractorId('');
      toast({ title: 'Preventive schedule saved' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Schedule could not be saved');
    } finally {
      setBusy(false);
    }
  };

  const generateDue = async (schedule: Schedule) => {
    const response = await fetch(`/api/maintenance/schedules/${schedule.id}/generate`, { method: 'POST' });
    const json = await response.json();
    if (!response.ok) {
      toast({
        title: 'Work order not generated',
        description: json.error || 'Please try again',
        variant: 'destructive',
      });
      return;
    }
    await qc.invalidateQueries({ queryKey: ['maintenance-schedules'] });
    await qc.invalidateQueries({ queryKey: ['maintenance-work-orders-list'] });
    toast({
      title: 'Preventive work order created',
      description: `${json.data.workOrder.reference} · ${json.data.ticket.reference}`,
    });
  };

  const toggleSchedule = async (schedule: Schedule) => {
    const response = await fetch(`/api/maintenance/schedules/${schedule.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !schedule.active }),
    });
    const json = await response.json();
    if (!response.ok) {
      toast({
        title: 'Schedule not updated',
        description: json.error || 'Please try again',
        variant: 'destructive',
      });
      return;
    }
    await qc.invalidateQueries({ queryKey: ['maintenance-schedules'] });
    toast({ title: schedule.active ? 'Schedule paused' : 'Schedule resumed' });
  };

  return (
    <MaintenanceSectionFrame
      title="Preventive maintenance"
      description="Plan recurring service for equipment and shared spaces."
      actions={
        <Button
          onClick={() => {
            setError('');
            setShowForm(true);
          }}
        >
          <Plus aria-hidden />
          Add schedule
        </Button>
      }
    >
      <Editor
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Add schedule"
        description="Choose an asset, set its service interval and pick the next due date."
      >
        <form onSubmit={saveSchedule} className="grid gap-4 sm:grid-cols-2">
          {options.isError && (
            <p role="alert" className="mm-failure sm:col-span-2">
              {options.error.message}
              <Button type="button" variant="outline" onClick={() => options.refetch()}>
                {copyText('common.retry')}
              </Button>
            </p>
          )}
          {options.data?.properties.length === 0 && (
            <p className="sm:col-span-2 text-sm">No properties are available for your account.</p>
          )}
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            {copyText('common.property')}
            <select
              className={cn(control, 'block w-full')}
              required
              value={propertyId}
              onChange={(event) => {
                setPropertyId(event.target.value);
                setContractorId('');
              }}
            >
              <option value="">{copyText('workspace.selectAProperty')}</option>
              {(options.data?.properties ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                  {item.area ? ` · ${item.area}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Asset / equipment
            <Input
              required
              minLength={2}
              maxLength={160}
              value={asset}
              onChange={(event) => setAsset(event.target.value)}
              placeholder="Water pump"
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            {copyText('common.location')}
            <Input
              maxLength={160}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Block B · roof plant room"
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Service category
            <select
              className={cn(control, 'block w-full')}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="plumbing">Plumbing</option>
              <option value="electrical">Electrical</option>
              <option value="structural">Building fabric</option>
              <option value="security">{copyText('common.security')}</option>
              <option value="other">Other / equipment</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Frequency
            <select
              className={cn(control, 'block w-full')}
              value={frequency}
              onChange={(event) => setFrequency(event.target.value)}
            >
              <option value="monthly">{copyText('common.monthly')}</option>
              <option value="quarterly">Quarterly</option>
              <option value="half_yearly">Every six months</option>
              <option value="yearly">Annually</option>
              <option value="custom">Custom interval</option>
            </select>
          </label>
          {frequency === 'custom' && (
            <label className="space-y-1 text-xs font-medium">
              Interval in months
              <Input
                type="number"
                min="1"
                max="60"
                value={intervalMonths}
                onChange={(event) => setIntervalMonths(event.target.value)}
              />
            </label>
          )}
          <label className="space-y-1 text-xs font-medium">
            Next service due
            <Input
              required
              type="datetime-local"
              value={nextDueAt}
              onChange={(event) => setNextDueAt(event.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Estimated budget (₦)
            <Input
              type="number"
              min="0"
              step="0.01"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Approved contractor
            <select
              className={cn(control, 'block w-full')}
              value={contractorId}
              onChange={(event) => setContractorId(event.target.value)}
            >
              <option value="">Assign when due</option>
              {availableContractors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.businessName}
                </option>
              ))}
            </select>
            {selectedProperty && availableContractors.length === 0 && (
              <span className="text-[10px] text-muted-foreground">
                No verified contractor is available for this organisation.
              </span>
            )}
          </label>
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            Maintenance task
            <textarea
              required
              minLength={10}
              maxLength={3000}
              rows={3}
              value={task}
              onChange={(event) => setTask(event.target.value)}
              className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm dark:bg-zinc-900"
              placeholder="Describe the scheduled service and completion criteria"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-rose-700 sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
              {copyText('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy || !propertyId || options.isLoading} specular>
              {busy ? copyText('common.saving') : 'Save schedule'}
            </Button>
          </div>
        </form>
      </Editor>
      <section className="mm-panel">
        <header className="mm-head">
          <h2>
            Service schedules {schedules.data && <span className="mm-count">{schedules.data.length}</span>}
          </h2>
          {schedules.data?.length ? (
            <span className="text-xs text-muted-foreground">
              {schedules.data.filter((item) => item.active && item.due).length} due for service
            </span>
          ) : null}
        </header>
        {schedules.isError ? (
          <div role="alert" className="mm-failure">
            {schedules.error.message}
            <Button variant="outline" size="sm" className="ml-2" onClick={() => schedules.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {copyText('common.retry')}
            </Button>
          </div>
        ) : schedules.isLoading ? (
          <div className="h-40 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        ) : schedules.data?.length ? (
          schedules.data.map((item) => (
            <article key={item.id} className="mm-service">
              <span className="mm-icon">
                <CalendarClock size={19} aria-hidden />
              </span>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3>{item.assetName}</h3>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        !item.active
                          ? 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800'
                          : item.due
                            ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200'
                            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
                      )}
                    >
                      {!item.active ? 'Paused' : item.due ? copyText('common.due') : copyText('common.scheduled')}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {item.frequency.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {options.data?.properties.find((property) => property.id === item.listingId)?.title ??
                      'Managed property'}{' '}
                    · {item.location} · {item.category}
                  </p>
                  <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{item.task}</p>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                    <p className="flex items-center gap-1.5">
                      <CalendarClock size={14} aria-hidden />
                      <span className="text-muted-foreground">Next due</span>
                      {new Date(item.nextDueAt).toLocaleDateString(regionTag, { dateStyle: 'medium' })}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Last serviced</span>{' '}
                      {item.lastServicedAt
                        ? new Date(item.lastServicedAt).toLocaleDateString(regionTag, { dateStyle: 'medium' })
                        : copyText('common.notRecorded')}
                    </p>
                  </div>
                  {item.contractor && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Contractor: {item.contractor.businessName}
                      {!item.contractor.verifiedAt ? ' · verification needed' : ''}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.workOrders[0] && (
                    <Link
                      href={`/dashboard/estate-manager/maintenance/${item.workOrders[0].ticketId}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-300 px-2 text-xs font-medium dark:border-zinc-700"
                    >
                      <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.workOrders[0].reference}
                    </Link>
                  )}
                  {item.active && item.due && !item.workOrders.length && (
                    <Button size="sm" onClick={() => void generateDue(item)} specular>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Generate work order
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => void toggleSchedule(item)}>
                    {item.active ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {item.active ? 'Pause' : 'Resume'}
                  </Button>
                </div>
              </div>
            </article>
          ))
        ) : (
          <Empty
            icon={CalendarClock}
            title="No service schedules yet"
            description="Set up recurring maintenance for an asset such as a water pump, lift or generator."
          >
            <Button
              variant="outline"
              onClick={() => {
                setError('');
                setShowForm(true);
              }}
            >
              <Plus aria-hidden />
              Add schedule
            </Button>
          </Empty>
        )}
      </section>
    </MaintenanceSectionFrame>
  );
}
