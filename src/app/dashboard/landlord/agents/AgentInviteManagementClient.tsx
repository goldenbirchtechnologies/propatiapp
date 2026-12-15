'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, ChevronRight, Clock3, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { apiEndpoints } from '@/lib/api';
import { AGENT_PERMISSION_PRESETS, agentPermissionLabel } from '@/lib/agent-permissions';
import { Facts, PageHead, SearchBox, Stats, Status, s } from '../_portfolio/Workspace';
import { date, count } from '../_portfolio/model';
import {
  Blank,
  downloadCsv,
  Export,
  Filters,
  Identity,
  Picker,
  Sheet,
  d,
} from '../_people/Directory';
import InviteWorkflow, { PropertyChoices, scopeIds, type PropertyItem } from './InviteWorkflow';

interface Invite {
  id: string;
  email: string;
  name: string | null;
  status: string;
  createdAt: string;
  permissions: string[];
  properties: string[];
  all: boolean;
}
function classification(invite: Invite) {
  const preset = Object.entries(AGENT_PERMISSION_PRESETS).find(
    ([, list]) =>
      list.length === invite.permissions.length &&
      list.every((id) => invite.permissions.includes(id))
  )?.[0];
  return preset === 'Agent' ? 'Commercial agent' : preset || 'Custom access';
}
const displayName = (a: Invite) => a.name || a.email.split('@')[0];
const scopeLabel = (a: Invite) =>
  a.all && a.status === 'pending'
    ? 'All properties'
    : count(a.properties.length, 'property', 'properties');

export default function AgentInviteManagementClient({
  properties,
  initialInvites,
  children,
}: {
  properties: PropertyItem[];
  initialInvites: Invite[];
  children: ReactNode;
}) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [property, setProperty] = useState('all');
  const [inviting, setInviting] = useState(false);
  const [agent, setAgent] = useState<Invite | null>(null);
  const [mode, setMode] = useState<'view' | 'revoke' | 'assign'>('view');
  const [selection, setSelection] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

  // Invites arrive newest first. Keep previous invitations available in history.
  const latest = new Map<string, Invite>();
  const history: Invite[] = [];
  for (const invite of initialInvites) {
    const key = invite.email.toLowerCase();
    if (latest.has(key) || !['active', 'pending'].includes(invite.status)) history.push(invite);
    if (!latest.has(key)) latest.set(key, invite);
  }
  const roster = [...latest.values()];
  const active = roster.filter((a) => a.status === 'active');
  const pending = roster.filter((a) => a.status === 'pending');
  const rows = (
    tab === 'history' ? history : tab === 'active' ? active : tab === 'pending' ? pending : roster
  ).filter(
    (a) =>
      (!query || [a.name, a.email].join(' ').toLowerCase().includes(query.trim().toLowerCase())) &&
      (role === 'all' || classification(a) === role) &&
      (property === 'all' || a.properties.includes(property))
  );
  const reset = () => {
    setTab('all');
    setQuery('');
    setRole('all');
    setProperty('all');
  };
  function open(invite: Invite, assign = false) {
    setAgent(invite);
    setMode(assign ? 'assign' : 'view');
    setSelection(invite.properties);
    setError('');
  }
  async function changeAccess() {
    if (!agent || busy || mode === 'view') return;
    setBusy(true);
    setError('');
    let revoked = false;
    try {
      await apiEndpoints.agentInvites.revoke(agent.id);
      revoked = true;
      if (mode === 'assign')
        await apiEndpoints.agentInvites.create({
          email: agent.email,
          permissions: agent.permissions,
          scope: 'specific',
          ...scopeIds(properties, selection),
        });
      toast({ title: mode === 'assign' ? 'Replacement invitation sent.' : 'Access revoked.' });
      setAgent(null);
    } catch {
      setError(
        revoked
          ? 'Previous access was revoked, but the new invitation failed. Close this window and invite the agent again.'
          : 'Could not revoke access. Please try again.'
      );
      if (revoked) setMode('view');
    } finally {
      setBusy(false);
      router.refresh();
    }
  }
  function exportRoster() {
    downloadCsv('propatibox-agent-roster', [
      ['Name', 'Email', 'Access', 'Status', 'Properties', 'Invited'],
      ...rows.map((a) => [
        a.name || '',
        a.email,
        classification(a),
        a.status,
        scopeLabel(a),
        date(a.createdAt),
      ]),
    ]);
  }
  return (
    <div className={s.workspace}>
      <PageHead
        title={copyText('navigation.agents')}
        description="Manage agent access, property assignments and marketing approvals."
        actions={
          <>
            <Export onClick={exportRoster} disabled={!rows.length} />
            <button className={s.primary} onClick={() => setInviting(true)}>
              <UserPlus size={16} />
              Invite agent
            </button>
          </>
        }
      />
      <Stats
        items={[
          { title: 'All agents', value: roster.length, icon: Users },
          { title: 'Active agents', value: active.length, icon: ShieldCheck },
          { title: 'Pending invites', value: pending.length, icon: Clock3 },
          {
            title: 'Properties assigned',
            value: new Set(active.flatMap((a) => a.properties)).size,
            icon: Building2,
          },
        ]}
      />
      <section className={d.directory} aria-label={copyText('workspace.agentDirectory')}>
        <Filters
          value={tab}
          onChange={setTab}
          items={[
            ['all', 'All agents', roster.length],
            ['active', 'Active', active.length],
            ['pending', 'Pending', pending.length],
            ['history', 'Invite history', history.length],
          ]}
        />
        <div className={d.toolbar}>
          <SearchBox query={query} setQuery={setQuery} placeholder="Search by name or email" />
          <Picker label="Access level" value={role} onChange={setRole}>
            <option value="all">All access levels</option>
            {[...new Set(initialInvites.map(classification))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Picker>
          <Picker label={copyText('common.property')} value={property} onChange={setProperty}>
            <option value="all">{copyText('navigation.allProperties')}</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Picker>
        </div>
        {!rows.length ? (
          <Blank
            icon={Users}
            title="No agents yet"
            detail="Invite an agent and choose the properties they can manage."
            reset={
              tab !== 'all' || query || property !== 'all' || role !== 'all' ? reset : undefined
            }
          >
            <button className={s.primary} onClick={() => setInviting(true)}>
              Invite your first agent
            </button>
          </Blank>
        ) : (
          <table className={d.records}>
            <thead>
              <tr>
                <th>{copyText('navigation.agent')}</th>
                <th>Access level</th>
                <th>{copyText('navigation.properties')}</th>
                <th>{copyText('common.status')}</th>
                <th>Invited</th>
                <th>{copyText('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <button className={d.identityLink} onClick={() => open(a)}>
                      <Identity name={displayName(a)} email={a.email} />
                    </button>
                  </td>
                  <td data-label="Access level">
                    {classification(a)}
                    <small>{count(a.permissions.length, 'permission')}</small>
                  </td>
                  <td data-label="Properties">{scopeLabel(a)}</td>
                  <td data-label="Status">
                    <Status value={a.status} />
                  </td>
                  <td data-label="Invited">{date(a.createdAt)}</td>
                  <td>
                    <div className={s.actions}>
                      {['active', 'pending'].includes(a.status) && (
                        <button
                          className={s.iconBtn}
                          title="Manage property assignments"
                          aria-label={'Manage properties for ' + displayName(a)}
                          onClick={() => open(a, true)}
                        >
                          <Building2 size={16} />
                        </button>
                      )}
                      <button
                        className={s.iconBtn}
                        title="View agent"
                        aria-label={'View ' + displayName(a)}
                        onClick={() => open(a)}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {children}
      {inviting && (
        <InviteWorkflow
          properties={properties}
          onClose={() => setInviting(false)}
          onSent={() => {
            setInviting(false);
            reset();
            router.refresh();
          }}
        />
      )}
      {agent && (
        <Sheet
          title={
            mode === 'assign'
              ? 'Property assignments'
              : mode === 'revoke'
                ? 'Revoke access?'
                : 'Agent details'
          }
          description={agent.email}
          onClose={() => setAgent(null)}
          busy={busy}
        >
          {mode === 'view' ? (
            <>
              <Identity name={displayName(agent)} email={classification(agent)} />
              <Facts
                items={[
                  ['Status', <Status key="status" value={agent.status} />],
                  ['Invited', date(agent.createdAt)],
                  ['Property access', scopeLabel(agent)],
                ]}
              />
              <div className={d.scroll}>
                {properties
                  .filter((p) => agent.properties.includes(p.id))
                  .map((p) => (
                    <div className={s.row} key={p.id}>
                      <Building2 size={16} />
                      {p.title}
                    </div>
                  ))}
                <h2>{copyText('operations.permissions')}</h2>
                {agent.permissions.map((v) => (
                  <div className={s.row} key={v}>
                    <ShieldCheck size={15} />
                    {agentPermissionLabel(v)}
                  </div>
                ))}
                {!agent.permissions.length && <small>No permissions recorded.</small>}
              </div>
              {['active', 'pending'].includes(agent.status) && !error && (
                <div className={d.end}>
                  <button className={s.danger} onClick={() => setMode('revoke')}>
                    {copyText('workflow.revoke')}
                  </button>
                  <button className={s.btn} onClick={() => setMode('assign')}>
                    {copyText('operations.manageProperties')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className={d.note}>
                {mode === 'assign'
                  ? 'Sending a replacement invitation revokes current access immediately. The agent must accept the new invitation to manage the selected properties.'
                  : 'This ends the invitation and removes the agent’s current property assignments.'}
              </p>
              {mode === 'assign' && (
                <PropertyChoices
                  properties={properties}
                  selected={selection}
                  onChange={setSelection}
                />
              )}
              <div className={d.end}>
                <button
                  className={s.btn}
                  disabled={busy}
                  onClick={() => {
                    setMode('view');
                    setError('');
                  }}
                >
                  {copyText('common.back')}
                </button>
                <button
                  className={mode === 'assign' ? s.primary : s.remove}
                  disabled={busy || (mode === 'assign' && !selection.length)}
                  onClick={changeAccess}
                >
                  {busy ? copyText('common.saving') : mode === 'assign' ? 'Revoke and resend' : copyText('workflow.revoke')}
                </button>
              </div>
            </>
          )}
          {error && (
            <p className={d.error} role="alert">
              {error}
            </p>
          )}
        </Sheet>
      )}
    </div>
  );
}
