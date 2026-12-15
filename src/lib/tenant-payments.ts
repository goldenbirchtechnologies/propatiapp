/** Tenant finance uses integer minor units throughout; invoices store major units. */
export const CONFIRMED_PAYMENT_STATUSES = ['in_escrow', 'commission_held', 'released'] as const;
export const isConfirmedPayment = (status: string) =>
  (CONFIRMED_PAYMENT_STATUSES as readonly string[]).includes(status);

export type PaymentRecord = {
  id: string;
  reference: string;
  type: string;
  status: string;
  amountKobo: number;
  currency: string;
  propertyId: string;
  property: string;
  address: string;
  payer: string;
  recipient: string;
  description: string;
  method: string;
  createdAt: string;
  paidAt: string | null;
  updatedAt: string;
  invoiceId: string | null;
  hasGatewayReference: boolean;
};
export type InvoiceRecord = {
  id: string;
  reference: string;
  type: string;
  status: string;
  amountKobo: number;
  currency: string;
  propertyId: string;
  property: string;
  address: string;
  recipient: string;
  dueDate: string;
  createdAt: string;
  paidAt: string | null;
  pendingPaymentId: string | null;
};
export type TenantFinanceData = {
  payments: PaymentRecord[];
  invoices: InvoiceRecord[];
  generatedAt: string;
  tenantName: string;
};

export function jsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
export function linkedInvoiceId(value: unknown): string | null {
  const data = jsonRecord(value);
  const id = data.invoiceId ?? jsonRecord(data.metadata).invoiceId;
  return typeof id === 'string' ? id : null;
}
export function paymentMethod(value: unknown): string {
  const data = jsonRecord(value);
  const channel = data.channel ?? jsonRecord(data.authorization).channel;
  return typeof channel === 'string' ? humanizePaymentType(channel) : 'Not recorded';
}
export function humanizePaymentType(value: string) {
  const labels: Record<string, string> = {
    short_let: 'Short let',
    caution: 'Caution deposit',
    service_charge: 'Service charge',
    service: 'Service charge',
    bank_transfer: 'Bank transfer',
    in_escrow: 'Held in escrow',
    commission_held: 'Payment confirmed',
    released: 'Payment confirmed',
    pending: 'Processing',
    failed: 'Failed',
    refunded: 'Refunded',
  };
  return (
    labels[value] ?? value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase())
  );
}
export const money = (minor: number, currency = 'NGN', region = 'en-NG') =>
  new Intl.NumberFormat(region, { style: 'currency', currency, minimumFractionDigits: 2 }).format(
    minor / 100,
  );
export const localDate = (date: string | null, region = 'en-NG') =>
  date
    ? new Date(date).toLocaleDateString(region, {
        timeZone: 'Africa/Lagos',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Not recorded';
export const localDay = (date: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date));
export const currentMonth = (now = new Date()) => localDay(now.toISOString()).slice(0, 7);
export const isPayableInvoice = (invoice: InvoiceRecord) =>
  ['sent', 'overdue'].includes(invoice.status) && invoice.amountKobo > 0;
export const isOverdueInvoice = (invoice: InvoiceRecord, now = new Date()) =>
  isPayableInvoice(invoice) && localDay(invoice.dueDate) < localDay(now.toISOString());
export const daysOverdue = (invoice: InvoiceRecord, now = new Date()) =>
  Math.max(
    0,
    Math.round(
      (Date.parse(localDay(now.toISOString())) - Date.parse(localDay(invoice.dueDate))) / 86400000,
    ),
  );

export function financeSummary(data: TenantFinanceData, currency: string, now = new Date()) {
  const invoices = data.invoices.filter((i) => i.currency === currency && isPayableInvoice(i));
  const payments = data.payments.filter((p) => p.currency === currency);
  const year = localDay(now.toISOString()).slice(0, 4);
  return {
    due: invoices.reduce((s, i) => s + i.amountKobo, 0),
    overdue: invoices.filter((i) => isOverdueInvoice(i, now)).reduce((s, i) => s + i.amountKobo, 0),
    processing: payments
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amountKobo, 0),
    processingCount: payments.filter((p) => p.status === 'pending').length,
    paidThisYear: payments
      .filter(
        (p) => isConfirmedPayment(p.status) && p.paidAt && localDay(p.paidAt).startsWith(year),
      )
      .reduce((s, p) => s + p.amountKobo, 0),
    nextInvoice: [...invoices].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null,
  };
}

export type StatementEntry = {
  id: string;
  date: string;
  reference: string;
  description: string;
  property: string;
  charge: number;
  payment: number;
  balance: number;
};
export function buildTenantStatement(
  data: TenantFinanceData,
  month: string,
  propertyId: string,
  currency: string,
) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Choose a valid statement month.');
  const matches = (r: { propertyId: string; currency: string }) =>
    r.currency === currency && (!propertyId || r.propertyId === propertyId);
  const invoices = data.invoices.filter(
    (i) => matches(i) && !['draft', 'cancelled'].includes(i.status),
  );
  const events: Omit<StatementEntry, 'balance'>[] = [];
  const missingDates = invoices.some((i) => i.status === 'paid' && !i.paidAt);
  for (const invoice of invoices) {
    events.push({
      id: invoice.id + '-charge',
      date: invoice.createdAt,
      reference: invoice.reference,
      description: humanizePaymentType(invoice.type),
      property: invoice.property,
      charge: invoice.amountKobo,
      payment: 0,
    });
    if (invoice.status === 'paid' && invoice.paidAt)
      events.push({
        id: invoice.id + '-payment',
        date: invoice.paidAt,
        reference: invoice.reference,
        description: 'Invoice payment',
        property: invoice.property,
        charge: 0,
        payment: invoice.amountKobo,
      });
  }
  events.sort(
    (a, b) => a.date.localeCompare(b.date) || b.charge - a.charge || a.id.localeCompare(b.id),
  );
  const opening = events
    .filter((e) => localDay(e.date).slice(0, 7) < month)
    .reduce((sum, e) => sum + e.charge - e.payment, 0);
  let balance = opening;
  const entries = events
    .filter((e) => localDay(e.date).startsWith(month))
    .map((e) => {
      balance += e.charge - e.payment;
      return { ...e, balance };
    });
  const otherPayments = data.payments.filter(
    (p) =>
      matches(p) &&
      isConfirmedPayment(p.status) &&
      p.paidAt &&
      localDay(p.paidAt).startsWith(month) &&
      !p.invoiceId,
  );
  return {
    opening,
    closing: balance,
    charges: entries.reduce((s, e) => s + e.charge, 0),
    payments: entries.reduce((s, e) => s + e.payment, 0),
    entries,
    otherPayments,
    missingDates,
  };
}

/** Quoted cells alone do not prevent spreadsheet formula injection. */
export function csvCell(value: unknown) {
  const text = String(value ?? '');
  return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
}
