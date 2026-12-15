'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  CheckCircle,
  ClipboardCheck,
  Clock,
  Flag,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusPill, formatDate } from '@/components/estate-portfolio/primitives';
import {
  base,
  Workspace,
  Summary,
  Panel,
  Filter,
  SearchField,
  NoResults,
  Empty,
} from '@/components/estate-tenancy/Workspace';

interface Task {
  id: string;
  title: string;
  assignee: string;
  date: string | null;
  score: number;
  priority: string;
  status: string;
}

const isPriority = (task: Task) => ['high', 'urgent'].includes(task.priority);

export default function TurnoverQueue({ tasks }: { tasks: Task[] }) {
  const copyText = useTranslations();

  const [view, setView] = useState('all');
  const [query, setQuery] = useState('');
  const open = tasks.filter((t) => !['completed', 'cancelled'].includes(t.status));
  const completed = tasks.filter((t) => t.status === 'completed');
  const priority = open.filter(isPriority);
  const scores = completed.map((t) => t.score).filter((n) => n > 0);
  const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const groups: Record<string, Task[]> = {
    all: tasks,
    open,
    completed,
    priority,
    cancelled: tasks.filter((t) => t.status === 'cancelled'),
  };
  const filtered = groups[view].filter((t) =>
    [t.title, t.assignee].some((v) => v.toLowerCase().includes(query.trim().toLowerCase()))
  );
  function scope(name: string) {
    return { selected: view === name, onClick: () => setView(view === name ? 'all' : name) };
  }

  return (
    <Workspace
      title={copyText('navigation.turnover')}
      description="Track move-out inspections, open tasks and completed handovers."
      actions={
        <Button variant="outline" asChild>
          <Link href={base + '/maintenance/inspections'}>
            <CalendarCheck />
            View inspections
          </Link>
        </Button>
      }
    >
      <Summary
        items={[
          { label: 'Open handovers', value: open.length, icon: Clock, tone: 'amber', ...scope('open') },
          { label: 'Completed', value: completed.length, icon: CheckCircle, ...scope('completed') },
          {
            label: 'High priority',
            value: priority.length,
            icon: Flag,
            tone: 'red',
            ...scope('priority'),
          },
          { label: 'Avg. checklist', value: average + '%', icon: ClipboardCheck, tone: 'blue' },
        ]}
      />
      <Panel
        title={view === 'completed' ? 'Recent handovers' : 'Turnover queue'}
        count={filtered.length}
        tools={
          <>
            <SearchField value={query} onChange={setQuery} placeholder="Search by listing or assignee" />
            <Filter label="Handover view" value={view} onChange={setView}>
              <option value="all">All tasks</option>
              <option value="open">{copyText('common.open')}</option>
              <option value="completed">{copyText('common.completed')}</option>
              <option value="priority">{copyText('support.highPriority')}</option>
              <option value="cancelled">{copyText('common.cancelled')}</option>
            </Filter>
          </>
        }
      >
        {!filtered.length ? (
          query || view !== 'all' ? (
            <NoResults
              reset={() => {
                setQuery('');
                setView('all');
              }}
            />
          ) : (
            <Empty
              icon={RefreshCw}
              title="No turnovers yet"
              description="When a turnover is scheduled, its assignee, priority and handover checklist will appear here."
            >
              <Button variant="outline" asChild>
                <Link href={base + '/portfolio?tab=units'}>
                  {copyText('workspace.viewUnits')}
                  <ArrowRight />
                </Link>
              </Button>
            </Empty>
          )
        ) : (
          <table className="em-table">
            <thead>
              <tr>
                <th>{copyText('common.listing')}</th>
                <th>{copyText('common.assignedTo')}</th>
                <th>{copyText('common.scheduled')}</th>
                <th>{copyText('common.priority')}</th>
                <th>{copyText('common.status')}</th>
                <th>Checklist</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id}>
                  <td>{t.title}</td>
                  <td data-label="Assigned to">{t.assignee}</td>
                  <td data-label="Scheduled">{formatDate(t.date)}</td>
                  <td data-label="Priority">
                    <StatusPill
                      value={t.priority}
                      tone={isPriority(t) ? 'danger' : t.priority === 'medium' ? 'warning' : 'neutral'}
                    />
                  </td>
                  <td data-label="Status">
                    <StatusPill value={t.status} />
                  </td>
                  <td data-label="Checklist">
                    <div>
                      {t.status === 'completed' && (t.score >= 80 ? 'Passed · ' : 'Conditional · ')}
                      {t.score}%
                      <progress
                        aria-label="Checklist completion"
                        max={100}
                        value={t.score}
                        className="mt-2 w-full min-w-24"
                      />
                    </div>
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
