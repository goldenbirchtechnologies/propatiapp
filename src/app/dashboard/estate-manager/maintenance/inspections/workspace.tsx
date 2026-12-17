'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ClipboardCheck, ClipboardList, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import MaintenanceSectionFrame, { Editor, Empty } from '../MaintenanceSectionFrame';

type Inspection = {
  id: string;
  title: string;
  inspectionType: string;
  conditionRating: string | null;
  scheduledFor: string | null;
  completedAt: string | null;
  status: string;
  inspectorName: string | null;
  notes: string | null;
  checklist: { item: string; result: string; notes?: string }[] | null;
  findings: { title: string; details?: string; severity: string }[] | null;
  photos: string[];
  followUpAt: string | null;
  maintenanceTicketIds: string[];
  unit: { id: string; unitNumber: string } | null;
};
type Building = {
  id: string;
  organizationId: string;
  estateListingId: string | null;
  name: string;
  organization: { name: string };
  units: { id: string; unitNumber: string }[];
  inspections: Inspection[];
};
const control = 'h-9 rounded-md border border-input bg-white px-3 text-sm dark:bg-zinc-900';

export default function InspectionsWorkspace() {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [title, setTitle] = useState('');
  const [inspectionType, setInspectionType] = useState('routine');
  const [scheduledFor, setScheduledFor] = useState('');
  const [notes, setNotes] = useState('');
  const [checklistText, setChecklistText] = useState('');
  const query = useQuery({
    queryKey: ['maintenance-inspections'],
    queryFn: async () => {
      const response = await fetch('/api/maintenance/inspections', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Inspections could not be loaded');
      return json.data as Building[];
    },
  });
  const buildings = query.data ?? [];
  const selected = buildings.find((item) => item.id === buildingId);

  const createInspection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const building = buildings.find((item) => item.id === buildingId);
    if (!building) return;
    setBusy(true);
    setError('');
    try {
      const checklist = checklistText
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => ({ item, result: 'pending' }));
      const response = await fetch(
        `/api/orgs/${building.organizationId}/buildings/${building.id}/inspections`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            inspectionType,
            ...(unitId ? { unitId } : {}),
            ...(scheduledFor ? { scheduledFor: new Date(scheduledFor).toISOString() } : {}),
            inspectorName: 'Estate management team',
            notes,
            checklist,
          }),
        },
      );
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Inspection could not be created');
      await queryClient.invalidateQueries({ queryKey: ['maintenance-inspections'] });
      setShowForm(false);
      setTitle('');
      setNotes('');
      setChecklistText('');
      setScheduledFor('');
      setUnitId('');
      toast({
        title: 'Inspection scheduled',
        description: 'The record is available in this property’s inspection history.',
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Inspection could not be created');
    } finally {
      setBusy(false);
    }
  };

  const updateInspection = async (building: Building, item: Inspection, status: string) => {
    const response = await fetch(
      `/api/orgs/${building.organizationId}/buildings/${building.id}/inspections`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspectionId: item.id, status }),
      },
    );
    const json = await response.json();
    if (!response.ok) {
      toast({
        title: 'Update failed',
        description: json.error || 'Inspection status could not be updated',
        variant: 'destructive',
      });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['maintenance-inspections'] });
    toast({ title: 'Inspection updated' });
  };

  const [defect, setDefect] = useState<Inspection | null>(null);
  const createDefect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!defect) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/maintenance/inspections/${defect.id}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: fields.get('title'),
          description: fields.get('description'),
          category: 'other',
          priority: 'medium',
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'The defect could not be linked');
      await queryClient.invalidateQueries({ queryKey: ['maintenance-inspections'] });
      await queryClient.invalidateQueries({ queryKey: ['estate-manager-maintenance'] });
      setDefect(null);
      toast({ title: 'Maintenance request created', description: json.data.reference });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <MaintenanceSectionFrame
      title={copyText('navigation.inspections')}
      description="Plan building visits and turn inspection findings into repair requests."
      actions={
        <Button
          disabled={!buildings.length}
          onClick={() => {
            setError('');
            setShowForm(true);
          }}
        >
          <Plus aria-hidden />
          {copyText('common.scheduleInspection')}
        </Button>
      }
    >
      <Editor
        open={showForm}
        onClose={() => setShowForm(false)}
        title={copyText('common.scheduleInspection')}
        description="Choose a building, then add a date and checklist for the visit."
      >
        <form onSubmit={createInspection} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium">
            {copyText('workspace.building')}
            <select
              required
              className={cn(control, 'block w-full')}
              value={buildingId}
              onChange={(event) => {
                setBuildingId(event.target.value);
                setUnitId('');
              }}
            >
              <option value="">Select a building</option>
              {buildings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.organization.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Unit (optional)
            <select
              className={cn(control, 'block w-full')}
              value={unitId}
              onChange={(event) => setUnitId(event.target.value)}
            >
              <option value="">Whole building</option>
              {selected?.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.unitNumber}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            {copyText('workspace.inspectionType')}
            <select
              className={cn(control, 'block w-full')}
              value={inspectionType}
              onChange={(event) => setInspectionType(event.target.value)}
            >
              <option value="routine">Routine</option>
              <option value="maintenance">Repair verification</option>
              <option value="condition">{copyText('workspace.condition')}</option>
              <option value="move_in">Move in</option>
              <option value="move_out">Move out</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Scheduled date
            <Input
              type="datetime-local"
              value={scheduledFor}
              onChange={(event) => setScheduledFor(event.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            {copyText('common.title')}
            <Input
              required
              minLength={3}
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Quarterly common-area inspection"
            />
          </label>
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            Checklist items <span className="font-normal text-muted-foreground">(one per line)</span>
            <textarea
              rows={4}
              value={checklistText}
              onChange={(event) => setChecklistText(event.target.value)}
              className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm dark:bg-zinc-900"
              placeholder={'Check water pump\nInspect fire exits\nTest common-area lighting'}
            />
          </label>
          <label className="space-y-1 text-xs font-medium sm:col-span-2">
            Inspection notes
            <textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm dark:bg-zinc-900"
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
            <Button type="submit" disabled={busy || !buildingId} specular>
              {busy ? copyText('common.saving') : 'Create inspection'}
            </Button>
          </div>
        </form>
      </Editor>
      <section className="mm-panel">
        <header className="mm-head">
          <h2>{copyText('navigation.buildings')} {query.data && <span className="mm-count">{query.data.length}</span>}</h2>
        </header>
        {query.isError ? (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
          >
            {query.error.message}
            <Button variant="outline" size="sm" className="ml-3" onClick={() => query.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {copyText('common.retry')}
            </Button>
          </div>
        ) : query.isLoading ? (
          <div className="h-40 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        ) : buildings.length === 0 ? (
          <Empty
            icon={Building2}
            title="No buildings available"
            description="You need access to a building to schedule an inspection."
          />
        ) : (
          buildings.map((building) => (
            <article key={building.id} className="mm-building">
              <header className="mm-head">
                <div className="mm-row">
                  <span className="mm-icon">
                    <Building2 aria-hidden size={20} />
                  </span>
                  <div>
                    <h3>{building.name}</h3>
                    <p className="text-xs text-muted-foreground">{building.organization.name}</p>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">
                  {building.inspections.length}{' '}
                  {building.inspections.length === 1 ? 'inspection' : 'inspections'}
                </span>
              </header>
              {building.inspections.length ? (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {building.inspections.map((item) => (
                    <div key={item.id} className="mm-inspection">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold">{item.title}</h3>
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-zinc-800">
                            {item.status.replaceAll('_', ' ')}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {item.inspectionType.replaceAll('_', ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.unit ? `Unit ${item.unit.unitNumber} · ` : ''}
                          {item.scheduledFor
                            ? new Date(item.scheduledFor).toLocaleString(regionTag, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : 'No date recorded'}
                          {item.conditionRating ? ` · Condition: ${item.conditionRating}` : ''}
                        </p>
                        {item.checklist?.length ? (
                          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                            {item.checklist.map((check, index) => (
                              <li
                                key={`${check.item}-${index}`}
                                className="text-[11px] text-muted-foreground"
                              >
                                <ClipboardCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                {check.item}: {check.result.replaceAll('_', ' ')}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {item.notes && (
                          <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                            {item.notes}
                          </p>
                        )}
                        {item.findings?.length ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {item.findings.map((finding, index) => (
                              <span
                                key={`${finding.title}-${index}`}
                                className="rounded bg-amber-50 px-2 py-1 text-[10px] text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
                              >
                                {finding.severity}: {finding.title}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {item.maintenanceTicketIds.length > 0 && (
                          <p className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                            {item.maintenanceTicketIds.length} linked maintenance request(s)
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {item.status !== 'completed' && item.status !== 'cancelled' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void updateInspection(
                                building,
                                item,
                                item.status === 'scheduled' ? 'in_progress' : 'completed',
                              )
                            }
                          >
                            {item.status === 'scheduled' ? 'Start inspection' : copyText('common.complete')}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setError('');
                            setDefect(item);
                          }}
                        >
                          Create maintenance request
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  icon={ClipboardList}
                  title="No inspections yet"
                  description="Schedule a visit to record the condition of this building or one of its units."
                >
                  <Button
                    variant="outline"
                    onClick={() => {
                      setError('');
                      setBuildingId(building.id);
                      setUnitId('');
                      setShowForm(true);
                    }}
                  >
                    <Plus aria-hidden />
                    Schedule visit
                  </Button>
                </Empty>
              )}
            </article>
          ))
        )}
      </section>
      <Editor
        open={!!defect}
        onClose={() => setDefect(null)}
        title="Create maintenance request"
        description={'Link a repair to ' + defect?.title}
      >
        <form onSubmit={createDefect} className="grid gap-4">
          <label>
            Defect title
            <Input required name="title" minLength={5} maxLength={200} />
          </label>
          <label>
            {copyText('common.description')}
            <textarea
              required
              name="description"
              rows={4}
              minLength={10}
              maxLength={4000}
              className="block w-full rounded-md border border-input bg-transparent p-3"
            />
          </label>
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
          <Button disabled={busy} specular>{busy ? copyText('common.creating') : copyText('workspace.createRequest')}</Button>
        </form>
      </Editor>
    </MaintenanceSectionFrame>
  );
}
