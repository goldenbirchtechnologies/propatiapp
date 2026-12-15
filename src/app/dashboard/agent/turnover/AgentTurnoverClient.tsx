'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { ClipboardCheck, Plus, KeyRound, Building2, Clock, ListChecks } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

import {
  AgentPageHeader,
  AgentSummary,
  AgentStatCard,
  AssignmentsLink,
  Blank,
  ClearResults,
  LoadingRows,
  LoadError,
  Refresh,
  ops,
  ToolbarSearch,
  ToolbarSelect,
} from '../_lib/operations';

const statuses = [
  { value: 'pending', label: 'Pending' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

type Property = { id: string; title: string; address: string };
type Task = {
  id: string;
  status: string;
  priority: string;
  notes: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  listing: { id: string; title: string; address: string } | null;
  assignedToUser: { id: string; fullName: string } | null;
};

export default function AgentTurnoverClient({ properties }: { properties: Property[] }) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listingId, setListingId] = useState(properties[0]?.id || '');
  const [notes, setNotes] = useState('');

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState('');
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/turnover-tasks');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load turnover tasks');
      setTasks(result.tasks || []);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load tasks.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const createTask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!listingId) return;
    setSaving(true);
    try {
      const response = await fetch('/api/turnover-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, assignedToUserId: undefined, notes, priority: 'medium' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to create task');
      setTasks((current) => [result.task, ...current]);
      setOpen(false);
      setNotes('');
      setQuery('');
      setFilter('all');
      toast({
        title: 'Turnover task created',
        description: 'The task is assigned to your agent workspace.',
      });
    } catch (error) {
      toast({
        title: 'Could not create task',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (task: Task, status: string) => {
    setUpdating(task.id);
    try {
      const response = await fetch(`/api/turnover-tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update task');
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? { ...item, ...result.task } : item))
      );
    } catch (error) {
      toast({
        title: 'Could not update task',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setUpdating('');
    }
  };

  const visible = tasks.filter(
    (task) =>
      (filter === 'all' || filter === task.status) &&
      [task.listing?.title, task.notes, task.assignedToUser?.fullName]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const count = (...states: string[]) =>
    loading || error ? '—' : tasks.filter((t) => states.includes(t.status)).length;
  return (
    <div className={ops.page}>
      <AgentPageHeader
        title={copyText('navigation.turnoverTasks')}
        description="Track handovers, cleaning and key returns across your properties."
        actions={
          <>
            <Refresh busy={loading || saving || !!updating} onClick={load} />
            {properties.length > 0 && !open && (
              <button
                className={ops.primary}
                disabled={loading || !!error}
                onClick={() => setOpen(true)}
              >
                <Plus />
                New task
              </button>
            )}
          </>
        }
      />
      <AgentSummary label="Turnover summary">
        <AgentStatCard label="To do" icon={<ListChecks />} value={count('pending', 'assigned')} />
        <AgentStatCard
          label={copyText('common.inProgress')}
          icon={<Clock />}
          accent="amber"
          value={count('in_progress')}
        />
        <AgentStatCard label={copyText('common.completed')} icon={<ClipboardCheck />} value={count('completed')} />
        <AgentStatCard label={copyText('navigation.properties')} icon={<Building2 />} value={properties.length} />
      </AgentSummary>
      {open && (
        <section className={ops.panel}>
          <div className={ops.top}>
            <h2>New turnover task</h2>
          </div>
          <form className={ops.form} onSubmit={createTask}>
            <label>
              {copyText('common.property')}
              <select
                required
                value={listingId}
                onChange={(event) => setListingId(event.target.value)}
              >
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Task note
              <input
                value={notes}
                maxLength={1000}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Confirm key return and meter reading"
              />
            </label>
            <div className="col-span-full flex justify-end gap-2">
              <button
                type="button"
                className={ops.secondary}
                disabled={saving}
                onClick={() => setOpen(false)}
              >
                {copyText('common.cancel')}
              </button>
              <button className={ops.primary} disabled={saving || loading || !!error}>
                {saving ? copyText('common.saving') : 'Create task'}
              </button>
            </div>
          </form>
        </section>
      )}
      <section className={ops.panel} aria-label="Turnover task list">
        {loading ? (
          <LoadingRows />
        ) : error ? (
          <LoadError message={error} retry={load} />
        ) : !tasks.length ? (
          <Blank
            icon={KeyRound}
            title="No turnover tasks yet"
            action={!properties.length && <AssignmentsLink />}
          >
            {properties.length
              ? 'Add a task to record what needs doing before the next handover.'
              : 'Ask the owner to enable turnover tasks on an active assignment before you create a task.'}
          </Blank>
        ) : (
          <>
            <div className={ops.tools}>
              <ToolbarSearch
                value={query}
                onChange={setQuery}
                placeholder="Search notes, people or properties"
              />
              <ToolbarSelect
                ariaLabel="Filter tasks by status"
                value={filter}
                onChange={setFilter}
                options={[{ value: 'all', label: 'All statuses' }, ...statuses]}
              />
            </div>
            {!visible.length ? (
              <ClearResults
                reset={() => {
                  setQuery('');
                  setFilter('all');
                }}
              />
            ) : (
              visible.map((task) => (
                <article className={ops.row} key={task.id}>
                  <div>
                    <h3>{task.notes || 'Property handover'}</h3>
                    <p>
                      {task.listing?.title || 'Property task'} ·{' '}
                      {task.assignedToUser?.fullName || copyText('common.unassigned')} · {task.priority} priority
                    </p>
                    {task.scheduledStart && (
                      <p>
                        Starts{' '}
                        {new Date(task.scheduledStart).toLocaleString(regionTag, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    )}
                  </div>
                  <select
                    className={ops.field}
                    disabled={!!updating}
                    aria-label={'Status for ' + (task.notes || task.listing?.title || task.id)}
                    value={task.status}
                    onChange={(e) => void updateStatus(task, e.target.value)}
                  >
                    {statuses.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </article>
              ))
            )}
          </>
        )}
      </section>
    </div>
  );
}
