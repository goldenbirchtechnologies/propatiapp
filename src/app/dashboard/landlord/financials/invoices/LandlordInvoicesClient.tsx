'use client';

import { useTranslations } from 'next-intl';
import { money } from '../../_finance/model';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock3, FileText, Plus, ReceiptText, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiEndpoints } from '@/lib/api';
import { localDay } from '@/lib/tenant-payments';
import { Facts, SearchBox } from '../../_portfolio/Workspace';
import { count, date, label, root } from '../../_portfolio/model';
import { Blank, Export, Filter, Segments } from '../../_rental/Shared';
import {
  Finance,
  Ledger,
  NoMatches,
  PaymentStatus,
  Result,
  Summary,
  useRecords,
  f,
  r,
  s,
} from '../../_finance/Finance';

type Party = { id: string; fullName: string };
type Property = { id: string; title: string };
type Agreement = { id: string; tenant: Party; listing: Property };
type Invoice = {
  id: string;
  invoiceNumber: string;
  tenant?: Party;
  listing?: Property;
  amount: string | number;
  type: string;
  dueDate: string;
  createdAt: string;
  status: string;
  notes?: string;
  items?: { description: string }[];
};

function Draft({ saved }: { saved: () => void }) {
  const copyText = useTranslations();

  const agreements = useRecords<Agreement[]>(
    '/api/agreements?status=fully_signed&limit=100',
    [],
    'Could not load tenancies.',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(form: FormData) {
    const agreement = agreements.data.find((a) => a.id === form.get('agreement'));
    if (!agreement || busy) return;
    setBusy(true);
    setError('');
    try {
      const amount = Number(form.get('amount'));
      await apiEndpoints.invoices.create({
        tenantId: agreement.tenant.id,
        listingId: agreement.listing.id,
        amount,
        dueDate: form.get('due'),
        type: form.get('type'),
        items: [{ description: String(form.get('description')).trim(), amount, quantity: 1 }],
      });
      toast.success('Draft invoice created');
      saved();
    } catch {
      setError('Could not create this draft. Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Result state={agreements}>
      {agreements.data.length ? (
        <form
          className={f.form}
          onSubmit={(e) => {
            e.preventDefault();
            void create(new FormData(e.currentTarget));
          }}
        >
          <label>
            Tenant and property
            <select name="agreement" defaultValue="" required>
              <option value="" disabled>
                Choose a signed agreement
              </option>
              {agreements.data.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.tenant.fullName} · {a.listing.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Charge
            <select name="type">
              <option value="rent">{copyText('navigation.rent')}</option>
              <option value="service">{copyText('common.serviceCharge')}</option>
              <option value="utility">{copyText('common.utilities')}</option>
              <option value="agreement">{copyText('workflow.agreement')}</option>
              <option value="other">{copyText('common.other')}</option>
            </select>
          </label>
          <label>
            {copyText('common.description')}
            <input name="description" type="text" required pattern=".*\S.*" maxLength={180} />
          </label>
          <label>
            {copyText('workspace.amountNaira')}
            <input type="number" name="amount" step="0.01" min="0.01" required />
          </label>
          <label>
            {copyText('common.dueDate')}
            <input name="due" type="date" required />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className={s.primary} disabled={busy}>
            {busy ? copyText('common.saving') : copyText('common.saveDraft')}
          </button>
        </form>
      ) : (
        <div className={f.form}>
          <p>
            No signed agreements found. Choose a tenant with a signed agreement to create an
            invoice.
          </p>
          <Link className={s.btn} href={root + '/agreements'}>
            {copyText('common.viewAgreements')}
          </Link>
        </div>
      )}
    </Result>
  );
}

function InvoiceDetails({ invoice: i, done }: { invoice: Invoice; done: () => void }) {
  const copyText = useTranslations();

  const [action, setAction] = useState<'send' | 'paid' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    if (!action || busy) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'send') await apiEndpoints.invoices.send(i.id);
      else await apiEndpoints.invoices.markPaid(i.id);
      toast.success(action === 'send' ? 'Invoice sent' : 'Invoice marked as paid');
      done();
    } catch {
      setError('Could not update the invoice. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function pdf() {
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/invoices/' + i.id + '/receipt');
      if (!res.ok) throw Error();
      const file = res.headers.get('content-type')?.includes('pdf');
      const url = file ? URL.createObjectURL(await res.blob()) : (await res.json()).pdfUrl;
      if (!url || (!file && !url.startsWith('https://'))) throw Error();
      const link = document.createElement('a');
      link.href = url;
      link.download = i.invoiceNumber + '.pdf';
      link.target = '_blank';
      link.rel = 'noopener';
      link.click();
      if (file) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Could not download the invoice PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Facts
        items={[
          ['Property', i.listing?.title],
          ['Charge', label(i.type)],
          ['Issued', date(i.createdAt)],
          ['Due', date(i.dueDate)],
          ['Amount', money(Number(i.amount))],
          ['Status', label(i.status)],
        ]}
      />
      {Array.isArray(i.items) &&
        i.items.map((item, index) => <p key={index}>{item.description}</p>)}
      {i.notes && <p>{i.notes}</p>}
      {error && <p role="alert">{error}</p>}
      {action ? (
        <div className={f.form}>
          <strong>
            {action === 'paid'
              ? 'Confirm you received ' + money(Number(i.amount)) + ' for this invoice.'
              : 'Send this invoice to ' + i.tenant?.fullName + '?'}
          </strong>
          <div className={s.actions}>
            <button className={s.btn} disabled={busy} onClick={() => setAction(null)}>
              {copyText('common.cancel')}
            </button>
            <button className={s.primary} disabled={busy} onClick={confirm}>
              {busy ? copyText('workflow.updating') : action === 'paid' ? 'Confirm payment' : 'Confirm send'}
            </button>
          </div>
        </div>
      ) : (
        <div className={s.actions}>
          <button className={s.btn} disabled={busy} onClick={pdf}>
            {copyText('common.downloadPdf')}
          </button>
          {!['paid', 'cancelled'].includes(i.status) && (
            <>
              <button className={s.btn} disabled={busy} onClick={() => setAction('paid')}>
                Mark paid
              </button>
              {i.tenant && (
                <button className={s.primary} disabled={busy} onClick={() => setAction('send')}>
                  Send invoice
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

export default function LandlordInvoicesClient() {
  const copyText = useTranslations();

  const params = useSearchParams();
  const [dialog, setDialog] = useState<'new' | Invoice | null>(
    params.get('new') === '1' ? 'new' : null,
  );
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [days, setDays] = useState('');
  const data = useRecords<Invoice[]>('/api/invoices?limit=100', [], 'Could not load invoices.');
  const invoices = data.data;
  const cutoff = days
    ? localDay(new Date(Date.now() - (Number(days) - 1) * 86400000).toISOString())
    : '';
  const matches = invoices.filter(
    (i) =>
      (!cutoff || localDay(i.createdAt) >= cutoff) &&
      [i.invoiceNumber, i.tenant?.fullName, i.listing?.title, i.type]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  const rows = matches.filter((i) => status === 'all' || status === i.status);
  const total = (statuses: string[]) => (
    <span>
      {money(
        invoices.reduce((sum, i) => sum + (statuses.includes(i.status) ? Number(i.amount) : 0), 0),
      )}
    </span>
  );
  function reset() {
    setStatus('all');
    setQuery('');
    setDays('');
  }
  function done() {
    setDialog(null);
    reset();
    data.retry();
  }
  return (
    <Finance
      title={copyText('navigation.invoices')}
      description="Create drafts, send invoices and track tenant payments."
      actions={
        <>
          <Export
            name="invoices"
            rows={[
              ['Invoice', 'Tenant', 'Property', 'Issue date', 'Due date', 'Amount (NGN)', 'Status'],
              ...rows.map((i) => [
                i.invoiceNumber,
                i.tenant?.fullName,
                i.listing?.title,
                date(i.createdAt),
                date(i.dueDate),
                i.amount,
                i.status,
              ]),
            ]}
          />
          <button className={s.primary} onClick={() => setDialog('new')}>
            <Plus size={17} />
            {copyText('workspace.createInvoice')}
          </button>
        </>
      }
    >
      <Result state={data}>
        <Summary
          items={[
            [
              'Invoiced',
              total(['sent', 'paid', 'overdue', 'pending']),
              FileText,
              'Excludes drafts and cancellations',
            ],
            [
              'Paid',
              total(['paid']),
              CheckCircle2,
              count(invoices.filter((i) => i.status === 'paid').length, 'paid invoice'),
            ],
            ['Awaiting payment', total(['sent', 'pending']), Clock3, 'Sent to tenants'],
            [
              'Overdue',
              total(['overdue']),
              TriangleAlert,
              count(invoices.filter((i) => i.status === 'overdue').length, 'overdue invoice'),
            ],
          ]}
        />
        <section className={r.directory}>
          <Segments
            items={['all', 'draft', 'sent', 'paid', 'overdue', 'cancelled'].map((value) => ({
              label: label(value),
              value,
              count:
                value === 'all' ? matches.length : matches.filter((i) => i.status === value).length,
            }))}
            value={status}
            onChange={setStatus}
          />
          <div className={r.toolbar}>
            <SearchBox
              query={query}
              setQuery={setQuery}
              placeholder="Invoice, tenant or property"
            />
            <Filter label="Issue date" value={days} onChange={setDays}>
              <option value="">All dates</option>
              {[30, 60, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </Filter>
          </div>
          <Ledger
            columns={['Invoice', 'Tenant', 'Due', 'Status', 'Amount', 'Actions']}
            rows={rows.map((i) => ({
              id: i.id,
              cells: [
                <>
                  <strong>{i.invoiceNumber}</strong>
                  <small>{date(i.createdAt)}</small>
                </>,
                <>
                  {i.tenant?.fullName || '—'}
                  <small>{i.listing?.title}</small>
                </>,
                date(i.dueDate),
                <PaymentStatus value={i.status} />,
                <strong>{money(Number(i.amount))}</strong>,
                <button
                  className={s.link}
                  aria-label={'View ' + i.invoiceNumber}
                  onClick={() => setDialog(i)}
                >
                  View invoice
                </button>,
              ],
            }))}
            empty={
              status !== 'all' || query || days ? (
                <NoMatches reset={reset} />
              ) : (
                <Blank
                  icon={ReceiptText}
                  title={copyText('workflow.emptyInvoices')}
                  detail="Create a draft for rent or a property charge. You can review it before sending it to your tenant."
                />
              )
            }
          />
          {invoices.length === 100 && <p className={r.notice}>Showing the latest 100 invoices.</p>}
        </section>
      </Result>
      <Dialog
        open={!!dialog}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <DialogContent className={s.popup + ' ' + f.dialog}>
          <DialogHeader>
            <DialogTitle>{dialog === 'new' ? copyText('workspace.createInvoice') : dialog?.invoiceNumber}</DialogTitle>
            <DialogDescription>
              {dialog === 'new'
                ? 'Save a draft to review before sending.'
                : dialog?.tenant?.fullName || 'Invoice details'}
            </DialogDescription>
          </DialogHeader>
          {dialog === 'new' ? (
            <Draft saved={done} />
          ) : (
            dialog && <InvoiceDetails invoice={dialog} done={done} />
          )}
        </DialogContent>
      </Dialog>
    </Finance>
  );
}
