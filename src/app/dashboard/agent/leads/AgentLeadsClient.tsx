'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Skyline } from '@/components/agent/workspace/property-art';
import biz from '@/components/agent/workspace/business.module.css';
import { useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Loader2, Plus, UserRound } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
  AgentCard,
  AgentEmptyState,
  AgentPageHeader,
  PrimaryAction,
  ToolbarSearch,
  ToolbarSelect,
} from '../_lib/agent-ui';

type Lead = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  stage: string;
  source: string;
  createdAt: string;
  listing: { title: string; address: string } | null;
};
type Property = { id: string; title: string; address: string };

export default function AgentLeadsClient({
  initialLeads,
  properties,
}: {
  initialLeads: Lead[];
  properties: Property[];
}) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [leads, setLeads] = useState(initialLeads);
  const params = useSearchParams();
  const [open, setOpen] = useState(properties.length > 0 && params.get('new') === '1');
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState('all');
  const visible = leads.filter(
    (lead) =>
      (stage === 'all' || lead.stage === stage) &&
      [lead.name, lead.email, lead.phone, lead.listing?.title]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim())
  );
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    listingId: properties[0]?.id ?? '',
    name: '',
    email: '',
    phone: '',
    source: 'manual',
    intent: 'rent',
    notes: '',
    consent: false,
  });

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/agent/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to add lead');
      setStage('all');
      setQuery('');
      setLeads((current) => [result.data, ...current]);
      setOpen(false);
      setForm((current) => ({ ...current, name: '', email: '', phone: '', notes: '', consent: false }));
      toast({ title: 'Lead added', description: 'The lead is now assigned to your CRM.' });
    } catch (error) {
      toast({
        title: 'Could not add lead',
        description: error instanceof Error ? error.message : 'Try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <AgentPageHeader
        title={copyText('navigation.leadsAndEnquiries')}
        description="Track prospects and arrange property viewings."
        actions={
          properties.length > 0 && (
            <PrimaryAction
              onClick={() => setOpen((value) => !value)}
              disabled={properties.length === 0}
              icon={open ? undefined : <Plus className="h-4 w-4" />}
            >
              {open ? copyText('workspace.closeForm') : 'Add lead'}
            </PrimaryAction>
          )
        }
      />
      {open && (
        <form
          onSubmit={submit}
          className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {copyText('common.property')}
              <select
                required
                value={form.listingId}
                onChange={(event) => setForm({ ...form, listingId: event.target.value })}
                className="mt-2 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {copyText('common.name')}
              <input
                required
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className="mt-2 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            <label className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {copyText('common.email')}
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                className="mt-2 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            <label className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {copyText('common.phone')}
              <input
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                className="mt-2 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
          </div>
          <label className="mt-4 block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {copyText('workspace.notes')}
            <textarea
              rows={3}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </label>
          <label className="mt-4 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(event) => setForm({ ...form, consent: event.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
            I have consent to store and contact this prospect.
          </label>
          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save lead
            </button>
          </div>
        </form>
      )}
      {properties.length === 0 && (
        <div className={biz.access}>
          <div>
            <h2 className="text-lg font-semibold">Get access to leads</h2>
            <p className="mb-4 mt-2 max-w-sm text-sm leading-relaxed">
              Ask the landlord to enable lead management on an active assignment before you add prospects.
            </p>
            <Link className="btn btn-primary" href="/dashboard/agent/properties">
              {copyText('workspace.viewAssignments')}
            </Link>
          </div>
          <Skyline />
        </div>
      )}
      {leads.length === 0 ? (
        properties.length > 0 &&
        !open && (
          <AgentCard>
            <AgentEmptyState
              icon={<UserRound />}
              title="No leads yet"
              description="Add a prospect to record their contact details and arrange a viewing."
            />
          </AgentCard>
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className={`${biz.toolbar} border-b border-border p-4`}>
            <ToolbarSearch value={query} onChange={setQuery} placeholder="Search prospects or properties" />
            <ToolbarSelect
              ariaLabel="Lead stage"
              value={stage}
              onChange={setStage}
              options={[
                { value: 'all', label: 'All stages' },
                ...Array.from(new Set(leads.map((l) => l.stage)), (value) => ({
                  value,
                  label: value.replaceAll('_', ' '),
                })),
              ]}
            />
          </div>
          {!visible.length ? (
            <AgentEmptyState
              title="No matching leads"
              action={
                <button
                  onClick={() => {
                    setStage('all');
                    setQuery('');
                  }}
                  className="text-sm font-semibold text-primary"
                >
                  {copyText('common.clearFilters')}
                </button>
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
                    <tr>
                      <th className="px-5 py-3">Prospect</th>
                      <th className="px-5 py-3">{copyText('common.property')}</th>
                      <th className="px-5 py-3">{copyText('common.stage')}</th>
                      <th className="px-5 py-3">{copyText('operations.source')}</th>
                      <th className="px-5 py-3">{copyText('workspace.added')}</th>
                      <th className="px-5 py-3 text-right">{copyText('common.next')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {visible.map((lead) => (
                      <tr key={lead.id}>
                        <td className="px-5 py-4">
                          <p className="font-medium text-zinc-900 dark:text-white">{lead.name}</p>
                          <p className="text-xs text-zinc-500">
                            {lead.email || lead.phone || copyText('operations.noContactDetail')}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-zinc-700 dark:text-zinc-300">
                          {lead.listing?.title || 'Unlinked property'}
                        </td>
                        <td className="px-5 py-4">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium capitalize text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                            {lead.stage.replaceAll('_', ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-4 capitalize text-zinc-600 dark:text-zinc-400">
                          {lead.source}
                        </td>
                        <td className="px-5 py-4 text-zinc-600 dark:text-zinc-400">
                          {new Date(lead.createdAt).toLocaleDateString(regionTag, {
                            day: '2-digit',
                            month: 'short',
                          })}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Link
                            href={`/dashboard/agent/schedule?leadId=${lead.id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                          >
                            <CalendarPlus className="h-4 w-4" />
                            {copyText('workspace.schedule')}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-zinc-100 md:hidden dark:divide-zinc-800">
                {visible.map((lead) => (
                  <article key={lead.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-zinc-900 dark:text-white">{lead.name}</p>
                        <p className="text-xs text-zinc-500">
                          {lead.listing?.title || 'Unlinked property'}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs capitalize text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                        {lead.stage.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">
                      {lead.email || lead.phone || copyText('operations.noContactDetail')}
                    </p>
                    <Link
                      href={`/dashboard/agent/schedule?leadId=${lead.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      {copyText('discovery.scheduleViewing')}
                    </Link>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
