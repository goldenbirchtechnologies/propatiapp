'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import type { TurnoverTaskStatus } from '@prisma/client';
import {
  ArrowUpDown,
  ArrowRight,
  CheckCircle2,
  Clock3,
  ClipboardList,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import { PageHead, SearchBox, Status, Facts, s } from '../_portfolio/Workspace';
import { count, label, root } from '../_portfolio/model';
import { Blank, Export, Picker, Sheet, d, downloadCsv } from '../_people/Directory';
import { Overview, Problem, o } from '../_operations/Overview';

export type TaskRow = {
  id: string;
  listing: { id: string; title: string; address: string } | null;
  assignedToUser: { fullName: string | null } | null;
  priority: string;
  status: TurnoverTaskStatus;
  notes: string | null;
  checklist: unknown;
  scheduledStart?: string;
  scheduledEnd?: string;
};
function items({ checklist }: TaskRow): string[] {
  const list =
    checklist && typeof checklist === 'object' && 'items' in checklist
      ? checklist.items
      : checklist;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) =>
    typeof item === 'string' ? [item] : typeof item?.label === 'string' ? [item.label] : []
  );
}
const when = (value?: string) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Lagos',
      }) + ' WAT'
    : 'Not scheduled';
const due = (t: TaskRow) => t.scheduledEnd || t.scheduledStart;
const title = (t: TaskRow) => t.notes || items(t)[0] || 'Turnover ' + t.id.slice(-6).toUpperCase();

export default function TurnoverClient({ initialTasks }: { initialTasks: TaskRow[] }) {
  const copyText = useTranslations();

  const [tasks, setTasks] = useState(initialTasks);
  const [q, setQ] = useState('');
  const [property, setProperty] = useState('all');
  const [sort, setSort] = useState('earliest');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<TaskRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const properties = new Map(
    tasks.flatMap((t) => (t.listing ? [[t.listing.id, t.listing.title] as const] : []))
  );
  const total = (...states: string[]) => tasks.filter((t) => states.includes(t.status)).length;
  const filtered = tasks
    .filter(
      (t) =>
        (property === 'all' || t.listing?.id === property) &&
        (status === 'all' || status === t.status) &&
        [title(t), t.listing?.title, t.assignedToUser?.fullName, t.id, ...items(t)]
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase())
    )
    .sort((a, b) => {
      if (sort === 'title') return title(a).localeCompare(title(b));
      const x = due(a),
        y = due(b);
      if (!x || !y) return Number(!!y) - Number(!!x);
      return x.localeCompare(y) * (sort === 'latest' ? -1 : 1);
    });
  const close = () => {
    setSelected(null);
    setDeleting(false);
    setError('');
  };
  async function save(task: TaskRow, next?: TurnoverTaskStatus) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/turnover-tasks/' + task.id,
        next
          ? {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: next }),
            }
          : { method: 'DELETE' }
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not update the task.');
      setTasks((rows) =>
        next
          ? rows.map((t) => (t.id === task.id ? { ...t, status: payload.task.status } : t))
          : rows.filter((t) => t.id !== task.id)
      );
      if (!next) setProperty('all');
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the task.');
    } finally {
      setBusy(false);
    }
  }
  const exportTasks = () =>
    downloadCsv('turnover-checklist', [
      ['Task', 'Property', 'Assigned to', 'Status', 'Priority', 'Start', 'End', 'Checklist'],
      ...filtered.map((t) => [
        title(t),
        t.listing?.title || '',
        t.assignedToUser?.fullName || '',
        t.status,
        t.priority,
        when(t.scheduledStart),
        when(t.scheduledEnd),
        items(t).join(' / '),
      ]),
    ]);
  return (
    <div className={s.workspace + ' ' + o.page}>
      <PageHead
        title={copyText('navigation.turnoverTasks')}
        description="Track cleaning, inspections and handovers between stays."
        actions={
          <>
            <Export disabled={!filtered.length} onClick={exportTasks} />
            <Link className={s.primary} href={root + '/maintenance'}>
              {copyText('navigation.maintenance')}
              <ArrowRight size={16} />
            </Link>
          </>
        }
      />
      <Overview
        items={[
          ['Total tasks', tasks.length, ClipboardList],
          ['To start', total('pending', 'assigned'), Clock3],
          ['In progress', total('in_progress'), PlayCircle],
          ['Completed', total('completed'), CheckCircle2],
        ]}
      />
      <section className={d.directory}>
        <div className={o.title}>
          <h2>{copyText('operations.handoverChecklist')}</h2>
          <small>{count(filtered.length, 'task')}</small>
        </div>
        <div className={d.toolbar}>
          <SearchBox query={q} setQuery={setQ} placeholder="Search tasks or vendors" />
          <Picker label={copyText('common.status')} value={status} onChange={setStatus}>
            <option value="all">{copyText('common.allStatuses')}</option>
            {['pending', 'assigned', 'in_progress', 'completed', 'cancelled'].map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </Picker>
          <Picker label={copyText('common.property')} value={property} onChange={setProperty}>
            <option value="all">{copyText('navigation.allProperties')}</option>
            {Array.from(properties, ([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Picker>
          <Picker label="Sort tasks" value={sort} onChange={setSort} icon={ArrowUpDown}>
            <option value="earliest">Due first</option>
            <option value="latest">Due last</option>
            <option value="title">Task name</option>
          </Picker>
        </div>
        {!filtered.length ? (
          <Blank
            icon={ClipboardList}
            title="No turnover tasks yet"
            detail="Tasks created by your agent or property manager will appear here. You can follow progress and mark work complete."
            reset={
              q || property !== 'all' || status !== 'all'
                ? () => {
                    setQ('');
                    setProperty('all');
                    setStatus('all');
                  }
                : undefined
            }
          >
            <Link className={s.btn} href={root + '/agents'}>
              Manage agents
              <ArrowRight size={15} />
            </Link>
          </Blank>
        ) : (
          <table className={d.records}>
            <thead>
              <tr>
                <th>Task and property</th>
                <th>{copyText('common.assignedTo')}</th>
                <th>{copyText('common.dueDate')}</th>
                <th>{copyText('common.priority')}</th>
                <th>{copyText('common.status')}</th>
                <th>{copyText('common.details')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id}>
                  <td>
                    <button className={o.open} onClick={() => setSelected(t)}>
                      {title(t)}
                    </button>
                    <small>{t.listing?.title}</small>
                  </td>
                  <td data-label="Assigned to">{t.assignedToUser?.fullName || copyText('common.unassigned')}</td>
                  <td data-label="Due date">{when(due(t))}</td>
                  <td data-label="Priority">{label(t.priority)}</td>
                  <td data-label="Status">
                    <Status
                      value={t.status === 'completed' ? 'resolved' : t.status}
                      text={label(t.status)}
                    />
                  </td>
                  <td>
                    <button className={s.btn} onClick={() => setSelected(t)}>
                      {copyText('common.view')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {selected && (
        <Sheet
          title={deleting ? 'Delete turnover task?' : 'Turnover details'}
          description={selected.listing?.title || 'Task details'}
          busy={busy}
          onClose={close}
        >
          <strong>{title(selected)}</strong>
          {deleting ? (
            <p>This permanently removes the task and its checklist.</p>
          ) : (
            <>
              <Facts
                items={[
                  ['Start', when(selected.scheduledStart)],
                  ['End', when(selected.scheduledEnd)],
                  ['Assigned to', selected.assignedToUser?.fullName || 'Unassigned'],
                  ['Status', label(selected.status)],
                ]}
              />
              {!!items(selected).length && (
                <ul className="list-disc pl-5">
                  {items(selected).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {error && <Problem>{error}</Problem>}
          <div className={s.actions}>
            {deleting ? (
              <>
                <button className={s.btn} disabled={busy} onClick={() => setDeleting(false)}>
                  {copyText('common.cancel')}
                </button>
                <button className={s.remove} disabled={busy} onClick={() => save(selected)}>
                  Delete task
                </button>
              </>
            ) : (
              <>
                {selected.status === 'in_progress' ? (
                  <button
                    className={s.primary}
                    disabled={busy}
                    onClick={() => save(selected, 'completed')}
                  >
                    Mark complete
                  </button>
                ) : ['pending', 'assigned'].includes(selected.status) ? (
                  <button
                    className={s.primary}
                    disabled={busy}
                    onClick={() => save(selected, 'in_progress')}
                  >
                    Start task
                  </button>
                ) : (
                  <button
                    className={s.primary}
                    disabled={busy}
                    onClick={() => save(selected, 'pending')}
                  >
                    Reopen task
                  </button>
                )}
                <button className={s.btn} disabled={busy} onClick={() => setDeleting(true)}>
                  <Trash2 size={15} />
                  {copyText('operations.delete')}
                </button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
