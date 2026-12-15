'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from '@/hooks/use-toast';
import {
  Building2,
  Download,
  FileText,
  Phone,
  Plus,
  Receipt,
  ShieldCheck,
  UserRound,
  Wrench,
} from 'lucide-react';
import { Facts, Panel, Sections, Status, Empty, s } from '../../_portfolio/Workspace';
import { date, label, money, root } from '../../_portfolio/model';
import { DetailHead, Message, Sheet, d } from '../../_people/Directory';

interface Tenant {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  idVerified: boolean;
  ninVerified: boolean;
  phoneVerified: boolean;
  employmentStatus: string | null;
  employmentType: string | null;
  employerName: string | null;
  jobTitle: string | null;
  yearlyIncome: string | null;
  incomeVerified: boolean;
  profileBio: string | null;
  guarantorName: string | null;
  guarantorPhone: string | null;
  guarantorRelationship: string | null;
}

interface Agreement {
  id: string;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  rentPeriod: string | null;
  rentAmount: number | null;
  cautionDeposit: number | null;
  serviceCharge: number | null;
  listing: { id: string; title: string; area: string; state: string } | null;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  amount: number;
  type: string;
  status: string;
  dueDate: Date;
  createdAt: Date;
}

interface Kyc {
  id: string;
  status: string;
  level: number;
  dojahRef: string | null;
  verifiedAt: Date | null;
}

interface Unit {
  id: string;
  buildingName: string | null;
  unitNumber: string;
  leaseStartDate: Date | null;
  leaseEndDate: Date | null;
}

interface Ticket {
  id: string;
  title: string;
  status: string;
  priority: string;
  category: string;
  createdAt: Date;
  resolutionNote: string | null;
}

interface TenantProfileClientProps {
  tenant: Tenant;
  agreements: Agreement[];
  invoices: Invoice[];
  outstanding: number;
  kyc: Kyc | null;
  units: Unit[];
  tickets: Ticket[];
}

const day = (v: Date | null) => date(v?.toISOString());
const check = (yes: boolean) => <Status value={yes ? 'verified' : 'not_verified'} />;

export default function TenantProfileClient({
  tenant: t,
  agreements,
  invoices,
  outstanding,
  kyc,
  units,
  tickets,
}: TenantProfileClientProps) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('Overview');
  const [invoiceOpen, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const router = useRouter();
  const lease = agreements[0];
  const listing = lease?.listing;
  async function createInvoice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const amount = Number(data.get('amount'));
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: t.id,
          amount,
          dueDate: data.get('due'),
          items: [{ description: data.get('description'), amount }],
          notes: data.get('notes'),
          type: data.get('type'),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not save the invoice.');
      setOpen(false);
      setTab('Invoices');
      toast({ title: 'Invoice draft created.' });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invoice. Try again.');
    } finally {
      setSaving(false);
    }
  }
  const overview = (
    <div className={s.split}>
      <Panel
        title={copyText('operations.tenancy')}
        icon={Building2}
        action={
          lease && (
            <Link className={s.link} href={root + '/agreements/' + lease.id}>
              {copyText('dashboard.viewAgreement')}
            </Link>
          )
        }
      >
        {listing && (
          <>
            <strong>{listing.title}</strong>
            <small>{[listing.area, listing.state].filter(Boolean).join(', ')}</small>
          </>
        )}
        {units.map((unit) => (
          <div className={s.row} key={unit.id}>
            <strong>{[unit.buildingName, unit.unitNumber].filter(Boolean).join(' · ')}</strong>
            <small>
              {day(unit.leaseStartDate)} – {day(unit.leaseEndDate)}
            </small>
          </div>
        ))}
        {lease && (
          <Facts
            items={[
              ['Lease term', day(lease.startDate) + ' – ' + day(lease.endDate)],
              [
                'Rent',
                money(lease.rentAmount) + (lease.rentPeriod ? ' · ' + lease.rentPeriod : ''),
              ],
              ['Caution deposit', money(lease.cautionDeposit)],
              ['Service charge', money(lease.serviceCharge)],
              [
                'Initial total',
                money(
                  (lease.rentAmount ?? 0) + (lease.cautionDeposit ?? 0) + (lease.serviceCharge ?? 0)
                ),
              ],
            ]}
          />
        )}
        <div className={s.row}>
          <span className={s.grow}>Outstanding invoices</span>
          <strong>{money(outstanding)}</strong>
        </div>
      </Panel>
      <Panel
        title={copyText('navigation.verification')}
        icon={ShieldCheck}
        action={<Status value={kyc?.status || 'not_started'} />}
      >
        <Facts
          items={[
            ['KYC level', kyc?.level],
            ['Identity', check(t.idVerified)],
            ['NIN', check(t.ninVerified)],
            ['Phone', check(t.phoneVerified)],
            ['Income', check(t.incomeVerified)],
            ['Verified on', day(kyc?.verifiedAt ?? null)],
            ['Reference', kyc?.dojahRef],
          ]}
        />
      </Panel>
    </div>
  );
  const profile = (
    <div className={s.pair}>
      <Panel title={copyText('onboarding.personalDetails')} icon={UserRound}>
        {t.profileBio && <p className={d.note}>{t.profileBio}</p>}
        <Facts
          items={[
            ['Email', t.email],
            ['Phone', t.phone],
            ['Employment', t.employmentStatus],
            ['Employment type', t.employmentType],
            ['Employer', t.employerName],
            ['Job title', t.jobTitle],
            ['Yearly income', money(t.yearlyIncome ? Number(t.yearlyIncome) : null)],
          ]}
        />
      </Panel>
      <Panel title={copyText('common.guarantor')} icon={ShieldCheck}>
        {t.guarantorName || t.guarantorPhone ? (
          <Facts
            items={[
              ['Name', t.guarantorName],
              ['Relationship', t.guarantorRelationship],
              ['Phone', t.guarantorPhone],
            ]}
          />
        ) : (
          <Empty title="No guarantor details" />
        )}
      </Panel>
    </div>
  );
  return (
    <div className={s.workspace}>
      <DetailHead
        parent="Tenants"
        name={t.fullName}
        email={t.email}
        src={t.avatarUrl}
        status={lease && <Status value={lease.status} />}
      >
        {t.phone && (
          <a className={s.iconBtn} aria-label="Call tenant" href={'tel:' + t.phone}>
            <Phone size={16} />
          </a>
        )}
        <Message tenantId={t.id} listingId={listing?.id} />
        <button
          className={s.primary}
          onClick={() => {
            setOpen(true);
            setError('');
          }}
        >
          <Plus size={16} />
          {copyText('workspace.createInvoice')}
        </button>
      </DetailHead>
      <Sections
        tab={tab}
        onChange={setTab}
        items={{
          Overview: overview,
          Profile: profile,
          Agreements: (
            <Panel title="Lease agreements" icon={FileText}>
              {!agreements.length && <Empty title="No agreements" />}
              {agreements.map((a) => (
                <div className={s.row} key={a.id}>
                  <div className={s.grow}>
                    <Link href={root + '/agreements/' + a.id}>
                      <strong>{a.listing?.title || copyText('common.agreement')}</strong>
                    </Link>
                    <small>
                      {day(a.startDate)} – {day(a.endDate)}
                    </small>
                  </div>
                  <strong>{money(a.rentAmount)}</strong>
                  <Status value={a.status} />
                  {a.status === 'fully_signed' && (
                    <a className={s.btn} href={'/api/agreements/' + a.id + '/pdf'}>
                      <Download size={15} />
                      PDF
                    </a>
                  )}
                </div>
              ))}
            </Panel>
          ),
          Invoices: (
            <Panel
              title="Recent invoices"
              icon={Receipt}
              action={<strong>{money(outstanding)} outstanding</strong>}
            >
              {!invoices.length && <Empty title={copyText('workflow.emptyInvoices')} />}
              {invoices.map((i) => (
                <div className={s.row} key={i.id}>
                  <div className={s.grow}>
                    <strong>{i.invoiceNumber}</strong>
                    <small>
                      {label(i.type)} · Due {day(i.dueDate)}
                    </small>
                  </div>
                  <strong>{money(i.amount)}</strong>
                  <Status
                    value={i.status === 'paid' ? 'active' : i.status}
                    text={label(i.status)}
                  />
                </div>
              ))}
            </Panel>
          ),
          Maintenance: (
            <Panel title={copyText('navigation.maintenanceRequests')} icon={Wrench}>
              {!tickets.length && <Empty title="No requests yet" />}
              {tickets.map((t) => (
                <div className={s.row} key={t.id}>
                  <div className={s.grow}>
                    <strong>{t.title}</strong>
                    <small>
                      {label(t.category)} · {label(t.priority)} priority · {day(t.createdAt)}
                    </small>
                    {t.resolutionNote && <small>{t.resolutionNote}</small>}
                  </div>
                  <Status value={t.status} />
                </div>
              ))}
            </Panel>
          ),
          Notes: (
            <Panel title="Working notes">
              <form
                className={d.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  setNotes([draft.trim(), ...notes]);
                  setDraft('');
                }}
              >
                <label>
                  Private notes
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
                </label>
                <div className={s.inline}>
                  <small>Notes stay here until you leave or reload this page.</small>
                  <button className={s.btn} disabled={!draft.trim()}>
                    Add note
                  </button>
                </div>
                {notes.map((note, i) => (
                  <p key={i} className={d.note}>
                    {note}
                  </p>
                ))}
              </form>
            </Panel>
          ),
        }}
      />
      {invoiceOpen && (
        <Sheet
          title={copyText('workspace.createInvoice')}
          description={'Save a draft for ' + t.fullName + '.'}
          onClose={() => setOpen(false)}
          busy={saving}
        >
          <form className={d.form} onSubmit={createInvoice}>
            <label>
              Invoice type
              <select name="type">
                {['rent', 'service', 'utility', 'agreement', 'other'].map((type) => (
                  <option key={type} value={type}>
                    {label(type)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {copyText('common.description')}
              <input required name="description" placeholder="What is this invoice for?" />
            </label>
            <div className={s.pair}>
              <label>
                {copyText('workspace.amountNaira')}
                <input type="number" name="amount" min=".01" step=".01" required />
              </label>
              <label>
                {copyText('common.dueDate')}
                <input type="date" required name="due" />
              </label>
            </div>
            <label>
              {copyText('operations.notesOptional')}
              <textarea name="notes" />
            </label>
            {error && (
              <p role="alert" className={d.error}>
                {error}
              </p>
            )}
            <div className={d.end}>
              <button
                className={s.btn}
                type="button"
                disabled={saving}
                onClick={() => setOpen(false)}
              >
                {copyText('common.cancel')}
              </button>
              <button className={s.primary} disabled={saving}>
                {saving ? copyText('common.saving') : copyText('common.saveDraft')}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
