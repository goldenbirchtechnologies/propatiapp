'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Phone, Plus, Wrench, Clock3, ClipboardCheck, CheckCircle2 } from 'lucide-react';
import { PageHead, SearchBox, Status, Facts, s } from '../_portfolio/Workspace';
import { propertiesPath, label, date, money, count } from '../_portfolio/model';
import { Blank, Export, Picker, Sheet, downloadCsv, d } from '../_people/Directory';
import { Overview, LoadingRows, Problem, o } from '../_operations/Overview';
type Property = { id: string; title: string; area: string };
type Ticket = {
  id: string;
  reference: string | null;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  slaState: string;
  createdAt: string;
  resolutionDueAt: string | null;
  resolutionNote: string | null;
  listing: { title: string } | null;
  space: { identifier: string; property: { name: string } } | null;
  unit: { unitNumber: string; building: { name: string } | null } | null;
  raisedByUser: { fullName: string } | null;
  assignedToUser: { fullName: string } | null;
};
const categories = ['plumbing', 'electrical', 'structural', 'security', 'cleaning', 'other'];
const priorities = ['low', 'medium', 'high', 'urgent'];
const location = (t: Ticket) =>
  [
    t.listing?.title || t.space?.property.name || t.unit?.building?.name,
    t.unit?.unitNumber || t.space?.identifier,
  ]
    .filter(Boolean)
    .join(' · ');
const reference = (t: Ticket) => t.reference || shortId(t.id);
type PendingApproval = {
  id: string;
  reference: string;
  title: string;
  scopeOfWork: string;
  estimatedCost: string | number | null;
  contractor: { businessName: string } | null;
  ticket: {
    id: string;
    reference: string | null;
    title: string;
    listing: { id: string; title: string } | null;
    space: { identifier: string; property: { name: string } } | null;
    unit: { unitNumber: string } | null;
  };
};

function shortId(id: string) {
  return `MNT-${id.slice(0, 8).toUpperCase()}`;
}

function options(values: string[]) {
  return values.map((v) => (
    <option key={v} value={v}>
      {label(v)}
    </option>
  ));
}
function NewRequest({
  properties,
  close,
  saved,
}: {
  properties: Property[];
  close: () => void;
  saved: () => void;
}) {
  const copyText = useTranslations();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submissionKey] = useState(() => crypto.randomUUID());
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (String(values.title).trim().length < 5 || String(values.description).trim().length < 10) {
      setError('Use at least 5 characters for the title and 10 for the description.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, submissionKey }),
      });
      if (!response.ok)
        throw new Error((await response.json()).error || 'Could not submit your request.');
      saved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit your request.');
      setBusy(false);
    }
  }
  return (
    <Sheet
      title={copyText('operations.newMaintenanceRequest')}
      description="Choose the property and describe what needs fixing."
      onClose={close}
      busy={busy}
    >
      {!properties.length ? (
        <div>
          <p>Add a property listing before reporting a repair.</p>
          <Link href={propertiesPath} className={s.link}>
            {copyText('workspace.viewProperties')}
          </Link>
        </div>
      ) : (
        <form className={d.form} onSubmit={submit}>
          <label>
            {copyText('common.property')}
            <select required name="listingId" defaultValue="">
              <option value="" disabled>
                {copyText('workspace.selectAProperty')}
              </option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} · {p.area}
                </option>
              ))}
            </select>
          </label>
          <label>
            {copyText('workspace.issueTitle')}
            <input
              name="title"
              required
              minLength={5}
              maxLength={200}
              placeholder="Leaking kitchen tap"
            />
          </label>
          <label>
            {copyText('common.category')}
            <select name="category" defaultValue="other">
              {options(categories)}
            </select>
          </label>
          <label>
            {copyText('common.priority')}
            <select name="priority" defaultValue="medium">
              {options(priorities)}
            </select>
          </label>
          <label>
            {copyText('common.description')}
            <textarea
              name="description"
              rows={4}
              required
              minLength={10}
              maxLength={5000}
              placeholder="Where is the issue and when did it start?"
            />
          </label>
          {error && <Problem>{error}</Problem>}
          <button className={s.primary} disabled={busy}>
            {busy ? copyText('common.submitting') : copyText('workflow.submit')}
          </button>
        </form>
      )}
    </Sheet>
  );
}
export default function LandlordMaintenanceClient({ properties }: { properties: Property[] }) {
  const copyText = useTranslations();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [approvalsLoading, setApprovalsLoading] = useState(true);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [approvalBusyId, setApprovalBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const [statusTab, setStatusTab] = useState('all');
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [notice, setNotice] = useState('');
  const reset = () => {
    setQ('');
    setStatusTab('all');
    setCategoryFilter('all');
    setPriorityFilter('all');
  };
  async function load() {
    setLoading(true);
    setError(null);
    try {
      const rows: Ticket[] = [];
      let page = 1;
      while (true) {
        const response = await fetch('/api/maintenance?limit=100&page=' + page, {
          cache: 'no-store',
        });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.data))
          throw new Error(payload.error || 'Could not load maintenance requests.');
        rows.push(...payload.data);
        if (!payload.data.length || page >= (payload.pagination?.totalPages ?? 1)) break;
        page++;
      }
      setTickets(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load requests.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const loadApprovals = async () => {
    setApprovalsLoading(true);
    setApprovalError(null);
    try {
      const response = await fetch('/api/maintenance/work-orders/pending-approval', {
        cache: 'no-store',
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || `Failed (${response.status})`);
      setPendingApprovals(Array.isArray(payload?.data) ? payload.data : []);
    } catch (err) {
      setApprovalError(err instanceof Error ? err.message : 'Could not load pending approvals');
    } finally {
      setApprovalsLoading(false);
    }
  };

  useEffect(() => {
    void loadApprovals();
  }, []);

  const decideApproval = async (workOrder: PendingApproval, decision: 'approved' | 'rejected') => {
    const reason = rejectionReasons[workOrder.id]?.trim();
    if (decision === 'rejected' && !reason) {
      setApprovalError('Add a reason before declining an estimate.');
      return;
    }
    const estimateLabel =
      workOrder.estimatedCost == null
        ? 'an estimate with no recorded amount'
        : new Intl.NumberFormat('en-NG', {
            style: 'currency',
            currency: 'NGN',
            maximumFractionDigits: 0,
          }).format(Number(workOrder.estimatedCost));
    if (
      decision === 'approved' &&
      !window.confirm(`Approve ${workOrder.reference} for ${estimateLabel}?`)
    )
      return;

    setApprovalBusyId(workOrder.id);
    setApprovalError(null);
    try {
      const response = await fetch(`/api/maintenance/work-orders/${workOrder.id}/approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          ...(decision === 'rejected' ? { reason } : {}),
          ...(decision === 'approved' && workOrder.estimatedCost != null
            ? { approvedBudget: Number(workOrder.estimatedCost) }
            : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || `Could not ${decision} this work order`);
      setPendingApprovals((current) => current.filter((item) => item.id !== workOrder.id));
      setRejectingId(null);
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'The approval decision could not be recorded'
      );
    } finally {
      setApprovalBusyId(null);
    }
  };

  const filtered = tickets.filter(
    (t) =>
      (statusTab === 'all' || t.status === statusTab) &&
      (priorityFilter === 'all' || priorityFilter === t.priority) &&
      (categoryFilter === 'all' || categoryFilter === t.category) &&
      [
        reference(t),
        t.title,
        t.description,
        location(t),
        t.assignedToUser?.fullName,
        t.raisedByUser?.fullName,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase())
  );
  const total = (...statuses: string[]) =>
    loading || error ? null : tickets.filter((t) => statuses.includes(t.status)).length;
  const create = (
    <button
      className={s.primary}
      onClick={() => {
        setNotice('');
        setCreating(true);
      }}
    >
      <Plus size={17} />
      {copyText('navigation.newRequest')}
    </button>
  );
  return (
    <div className={s.workspace + ' ' + o.page}>
      <PageHead
        title={copyText('navigation.maintenanceRequests')}
        description="Track repairs and review estimates for your properties."
        actions={
          <>
            <a className={s.btn} href="tel:+23412908820">
              <Phone size={16} />
              Call facility desk
            </a>
            {create}
          </>
        }
      />
      <Overview
        items={[
          ['Open requests', total('open'), Wrench],
          ['In progress', total('assigned', 'in_progress'), Clock3],
          [
            'Awaiting approval',
            approvalsLoading || approvalError ? null : pendingApprovals.length,
            ClipboardCheck,
          ],
          ['Resolved or closed', total('resolved', 'closed'), CheckCircle2],
        ]}
      />
      {notice && (
        <p role="status" className={o.notice}>
          {notice}
        </p>
      )}
      {approvalError && <Problem retry={loadApprovals}>{approvalError}</Problem>}
      {approvalsLoading ? (
        <LoadingRows />
      ) : (
        !!pendingApprovals.length && (
          <section className={d.directory}>
            <div className={o.title}>
              <h2>Estimates awaiting approval</h2>
            </div>
            {pendingApprovals.map((w) => (
              <article className={o.approval} key={w.id}>
                <div className={o.between}>
                  <strong>{w.title}</strong>
                  <strong>
                    {w.estimatedCost == null ? 'No estimate' : money(Number(w.estimatedCost))}
                  </strong>
                </div>
                <p>
                  {[
                    w.ticket.listing?.title || w.ticket.space?.property.name,
                    w.ticket.unit?.unitNumber || w.ticket.space?.identifier,
                    w.contractor?.businessName,
                    w.reference,
                    w.ticket.reference || shortId(w.ticket.id),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p>{w.scopeOfWork}</p>
                {rejectingId === w.id && (
                  <label className={d.field}>
                    Reason for declining
                    <textarea
                      maxLength={1500}
                      value={rejectionReasons[w.id] || ''}
                      onChange={(e) =>
                        setRejectionReasons({ ...rejectionReasons, [w.id]: e.target.value })
                      }
                    />
                  </label>
                )}
                <div className={s.actions}>
                  {rejectingId === w.id ? (
                    <>
                      <button
                        className={s.btn}
                        disabled={!!approvalBusyId}
                        onClick={() => setRejectingId(null)}
                      >
                        {copyText('common.cancel')}
                      </button>
                      <button
                        className={s.remove}
                        disabled={!!approvalBusyId || !rejectionReasons[w.id]?.trim()}
                        onClick={() => decideApproval(w, 'rejected')}
                      >
                        Confirm decline
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className={s.primary}
                        disabled={!!approvalBusyId}
                        onClick={() => decideApproval(w, 'approved')}
                      >
                        Approve estimate
                      </button>
                      <button
                        className={s.btn}
                        disabled={!!approvalBusyId}
                        onClick={() => setRejectingId(w.id)}
                      >
                        {copyText('public.decline')}
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </section>
        )
      )}
      <section className={d.directory}>
        <div className={o.title}>
          <h2>Repair requests</h2>
          <Export
            disabled={!!error || loading || !filtered.length}
            onClick={() =>
              downloadCsv('maintenance', [
                [
                  'Reference',
                  'Issue',
                  'Property',
                  'Category',
                  'Priority',
                  'Status',
                  'Reported',
                  'Assigned to',
                ],
                ...filtered.map((t) => [
                  reference(t),
                  t.title,
                  location(t),
                  t.category,
                  t.priority,
                  t.status,
                  t.createdAt,
                  t.assignedToUser?.fullName || '',
                ]),
              ])
            }
          />
        </div>
        <div className={d.toolbar}>
          <SearchBox query={q} setQuery={setQ} placeholder="Search requests or properties" />
          <Picker value={statusTab} onChange={setStatusTab} label={copyText('common.status')}>
            <option value="all">{copyText('common.allStatuses')}</option>
            {options(['open', 'assigned', 'in_progress', 'resolved', 'closed'])}
          </Picker>
          <Picker value={categoryFilter} onChange={setCategoryFilter} label={copyText('common.category')}>
            <option value="all">{copyText('common.allCategories')}</option>
            {options(categories)}
          </Picker>
          <Picker value={priorityFilter} onChange={setPriorityFilter} label={copyText('common.priority')}>
            <option value="all">All priorities</option>
            {options(priorities)}
          </Picker>
        </div>
        {loading ? (
          <LoadingRows />
        ) : error ? (
          <Problem retry={load}>{error}</Problem>
        ) : !filtered.length ? (
          <Blank
            title={copyText('operations.noMaintenanceRequestsYet')}
            icon={Wrench}
            detail="Report a repair here. Requests from tenants and property managers will also appear in this list."
            reset={
              q || priorityFilter !== 'all' || categoryFilter !== 'all' || statusTab !== 'all'
                ? reset
                : undefined
            }
          >
            <div className={s.actions}>
              {create}
              <Link className={s.btn} href={propertiesPath}>
                {copyText('workspace.viewProperties')}
              </Link>
            </div>
          </Blank>
        ) : (
          <>
            <table className={d.records}>
              <thead>
                <tr>
                  <th>{copyText('support.request')}</th>
                  <th>{copyText('common.priority')}</th>
                  <th>{copyText('operations.reported')}</th>
                  <th>{copyText('common.assignedTo')}</th>
                  <th>{copyText('common.status')}</th>
                  <th>{copyText('common.details')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <button className={o.open} onClick={() => setSelected(t)}>
                        {t.title}
                      </button>
                      <small>{location(t)}</small>
                      <small>{reference(t)}</small>
                    </td>
                    <td data-label="Priority">
                      {label(t.priority)}
                      <small>{label(t.category)}</small>
                    </td>
                    <td data-label="Reported">
                      {date(t.createdAt)}
                      <small>
                        {t.slaState && t.slaState !== 'not_recorded' && label(t.slaState)}
                      </small>
                    </td>
                    <td data-label="Assigned to">{t.assignedToUser?.fullName || copyText('common.unassigned')}</td>
                    <td data-label="Status">
                      <Status value={t.status} />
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
            <footer className={d.footer}>
              {copyText('common.showing')} {filtered.length} of {count(tickets.length, 'request')}
            </footer>
          </>
        )}
      </section>
      {creating && (
        <NewRequest
          properties={properties}
          close={() => setCreating(false)}
          saved={() => {
            setCreating(false);
            reset();
            setNotice('Maintenance request submitted.');
            void load();
          }}
        />
      )}
      {selected && (
        <Sheet
          title={selected.title}
          description={reference(selected) + ' · ' + location(selected)}
          onClose={() => setSelected(null)}
        >
          <p>{selected.description}</p>
          <Facts
            items={[
              ['Status', label(selected.status)],
              ['Priority', label(selected.priority)],
              ['Category', label(selected.category)],
              ['Assigned to', selected.assignedToUser?.fullName],
              ['Reported by', selected.raisedByUser?.fullName],
              ['Reported', date(selected.createdAt)],
              ['Resolution due', date(selected.resolutionDueAt)],
              ['Resolution', selected.resolutionNote],
            ]}
          />
        </Sheet>
      )}
    </div>
  );
}
