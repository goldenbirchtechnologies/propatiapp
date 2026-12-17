import { z } from 'zod';

// RemitaConnect test credentials belong to this gateway only. Never send them
// to the first-generation merchant endpoint or follow a gateway redirect.
// The confirmed demo gateway exposes Connect APIs directly under /api/v1.
const origin = 'https://api-gateway.remitademo.net';
const root = origin + '/api/v1';

function configuredRoot() {
  const raw = (process.env.REMITA_CONNECT_BASE_URL || process.env.REMITA_BASE_URL || '').replace(
    /\/+$/,
    ''
  );
  try {
    const url = new URL(raw);
    if (url.origin !== origin || url.search || url.hash) return null;
    if (url.pathname === '' || url.pathname === '/' || url.pathname === '/api/v1') return root;
  } catch {
    /* Configuration is reported by connectDemoConfigured. */
  }
  return null;
}

export function connectDemoConfigured() {
  return (
    process.env.NODE_ENV !== 'production' &&
    !!configuredRoot() &&
    /^sk_test_\S+$/.test(process.env.REMITA_API_SECRET_KEY ?? '')
  );
}

export class ConnectError extends Error {
  constructor(
    readonly reason:
      'configuration' | 'authentication' | 'transport' | 'response' | 'product' | 'mismatch',
    message: string,
    readonly httpStatus?: number,
    readonly gatewayStatus?: string
  ) {
    super(message);
    this.name = 'ConnectError';
  }
}

const id = z
  .union([z.string(), z.number().int().safe()])
  .transform(String)
  .pipe(z.string().regex(/^[a-zA-Z0-9_-]{1,96}$/));
const label = z.string().trim().min(1).max(500);
const amount = z
  .union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/)])
  .transform(Number)
  .pipe(z.number().finite().nonnegative());
const rrr = z.string().regex(/^\d{12}$/);
const envelope = z.object({ status: z.string(), data: z.unknown(), message: z.string().optional() });
function invalid() {
  return new ConnectError('response', 'Remita returned an unexpected response.');
}
function segment(value: string) {
  const parsed = id.safeParse(value);
  if (!parsed.success) throw new ConnectError('product', 'Invalid Remita identifier.');
  return parsed.data;
}

async function request<S extends z.ZodTypeAny>(
  path: string,
  schema: S,
  body?: object
): Promise<z.output<S>> {
  const requestRoot = configuredRoot();
  if (!connectDemoConfigured() || !requestRoot)
    throw new ConnectError(
      'configuration',
      'Configure the RemitaConnect demo host and test secret key outside production.'
    );
  let res: Response;
  let payload: unknown;
  try {
    res = await fetch(requestRoot + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        secretKey: process.env.REMITA_API_SECRET_KEY!,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    payload = await res.json().catch(() => null);
  } catch {
    throw new ConnectError('transport', 'The Remita demo gateway could not be reached.');
  }
  const parsed = envelope.safeParse(payload);
  if (res.status === 401 || res.status === 403 || (parsed.success && parsed.data.status === '04'))
    throw new ConnectError(
      'authentication',
      'Remita rejected the demo credentials. Check the RemitaConnect test key and product access.',
      res.status
    );
  if (parsed.success && parsed.data.status === '06')
    throw new ConnectError(
      'authentication',
      parsed.data.message || 'Remita rejected the request because this IP is not whitelisted.',
      res.status,
      '06'
    );
  if (!res.ok) throw new ConnectError('response', 'Remita demo request failed.', res.status);
  if (!parsed.success) throw invalid();
  if (parsed.data.status !== '00')
    throw new ConnectError(
      'response',
      parsed.data.message
        ? `Remita returned status ${parsed.data.status}: ${parsed.data.message}`
        : `Remita returned status ${parsed.data.status}.`,
      res.status,
      parsed.data.status
    );
  const result = schema.safeParse(parsed.data.data);
  if (!result.success) throw invalid();
  return result.data;
}

const biller = z.object({ billerId: id, billerName: label, billerShortName: z.string().nullish() });
const billerList = z.array(z.unknown()).transform((rows) =>
  rows.flatMap((row) => {
    const parsed = biller.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  })
);
const field = z.object({
  variable_name: label,
  required: z.boolean().optional(),
  validation: z.boolean().optional(),
});
const product = z.object({
  billPaymentProductId: id,
  billPaymentProductName: label,
  amount: amount.optional(),
  isAmountFixed: z.boolean().optional(),
  currency: z.string().optional(),
  metadata: z.object({ customFields: z.array(field).nullish() }).nullish(),
});
export type Biller = z.infer<typeof biller>;
export const isStampProduct = (name: string) =>
  /\bstamp[\s_-]*dut(?:y|ies)\b|\be[\s-]?stamping\b/i.test(name);

const vendingValidation = z
  .object({
    name: z.string().trim().nullish(),
    accountNumber: z.string().trim().nullish(),
    phoneNumber: z.string().trim().nullish(),
    email: z.string().trim().nullish(),
    productCode: id,
    minAmount: amount.nullish(),
    maxAmount: amount.nullish(),
    meterNumber: z.string().trim().nullish(),
    address: z.string().trim().nullish(),
  })
  .passthrough();

const vendingTransaction = z
  .object({
    amount: amount,
    productCode: id,
    categoryCode: z.string().trim().nullish(),
    token: z.string().trim().nullish(),
    extraTokens: z.unknown().nullish(),
    unit: amount.nullish(),
    clientReference: id.nullish(),
    paymentIdentifier: id.nullish(),
    status: z.string().trim().nullish(),
  })
  .passthrough();

export type ConnectVendingValidation = z.infer<typeof vendingValidation>;
export type ConnectVendingTransaction = z.infer<typeof vendingTransaction>;

const prepaidProducts: Record<string, string> = {
  ekedc: '101',
  ikedc: '103',
  ibedc: '105',
  eedc: '107',
  phed: '110',
  cie: '219',
  kaedc: '220',
  aedc: '300',
  kedco: '302',
  jedco: '303',
  spark_meter: '307',
  apl: '312',
  bedc: '315',
};

const discoAliases: Record<string, string> = {
  ekedc: 'ekedc',
  eko: 'ekedc',
  ikedc: 'ikedc',
  ikeja: 'ikedc',
  ibedc: 'ibedc',
  ibadan: 'ibedc',
  eedc: 'eedc',
  enugu: 'eedc',
  phed: 'phed',
  ph: 'phed',
  phedc: 'phed',
  cie: 'cie',
  kaedc: 'kaedc',
  kaduna: 'kaedc',
  aedc: 'aedc',
  abuja: 'aedc',
  kedco: 'kedco',
  kano: 'kedco',
  jedco: 'jedco',
  jos: 'jedco',
  spark_meter: 'spark_meter',
  sparkmeter: 'spark_meter',
  apl: 'apl',
  aba: 'apl',
  bedc: 'bedc',
  benin: 'bedc',
};

/** Return the explicitly reviewed Remita product for a prepaid DisCo. */
export function remitaPrepaidProductCode(disco: string | null | undefined) {
  const key = (disco || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return prepaidProducts[discoAliases[key] || key] || '';
}

export function remitaVendingConfigured() {
  return connectDemoConfigured();
}

export function validateConnectMeter(productCode: string, accountNumber: string) {
  return request('/vending/validate', vendingValidation, { productCode, accountNumber });
}

export function vendConnectElectricity(input: {
  productCode: string;
  clientReference: string;
  amount: number;
  accountNumber: string;
  phoneNumber?: string;
}) {
  return request('/vending/transactions', vendingTransaction, {
    productCode: input.productCode,
    clientReference: input.clientReference,
    amount: input.amount,
    data: {
      accountNumber: input.accountNumber,
      ...(input.phoneNumber ? { phoneNumber: input.phoneNumber } : {}),
    },
  });
}

export function queryConnectVending(reference: string) {
  return request('/vending/query-transaction/' + segment(reference), vendingTransaction);
}

export function getBillers(page: number) {
  return request('/biller/get-billers?page=' + page + '&size=2000', billerList);
}
export function getCategories(page: number) {
  return request(
    '/biller/get-categories?page=' + page + '&size=20',
    z.array(z.object({ categoryId: id, categoryName: label }))
  );
}
export function getBillersByCategory(categoryId: string) {
  return request('/biller/get-biller-by-category/' + segment(categoryId), billerList);
}
export async function getBillerProducts(billerId: string) {
  const result = await request(
    '/biller/' + segment(billerId) + '/products',
    z.object({ billerId: id, products: z.array(product) })
  );
  if (result.billerId !== billerId) throw invalid();
  return result.products;
}

const pages = <T extends z.ZodTypeAny>(row: T) =>
  z.object({ totalPage: z.number().int().nonnegative(), items: z.array(row) });
export function getUtilityCategories(page: number) {
  return request(
    '/vending/categories?page=' + page + '&size=20',
    pages(z.object({ id, code: label, name: label }))
  );
}
export function getProviders(categoryId: string) {
  return request(
    '/vending/providers/category/' + segment(categoryId),
    z.array(z.object({ code: id, name: label }))
  );
}
export function getElectricityProducts(provider: string, page: number) {
  return request(
    '/vending/products?page=' +
      page +
      '&pageSize=20&countryCode=NGA&categoryCode=electricity&provider=' +
      segment(provider),
    pages(z.object({ name: label, code: id, countryCode: z.literal('NGA') }))
  );
}

// Bind an explicitly reviewed biller/product pair to the existing duty order.
// Discovering a similar product name never authorizes a remittance.
export function connectService(authority: string, state?: string | null) {
  const suffix =
    authority === 'FIRS'
      ? 'NRS'
      : authority === 'SIRS'
        ? 'SIRS_' + state?.trim().toUpperCase().replace(/\W+/g, '_')
        : authority;
  const value = process.env['REMITA_CONNECT_STAMP_' + suffix]?.trim() || '';
  return /^[\w-]{1,96}:[\w-]{1,96}$/.test(value) ? value : '';
}

export async function initiateConnectDuty(
  service: string,
  orderId: string,
  expected: number,
  payer: { payerName: string; payerEmail: string; payerPhone: string }
) {
  const [billerId, productId] = service.split(':');
  const products = await getBillerProducts(billerId);
  const selected = products.find((x) => x.billPaymentProductId === productId);
  if (
    !selected ||
    !isStampProduct(selected.billPaymentProductName) ||
    selected.currency !== 'NGN' ||
    selected.isAmountFixed === undefined ||
    (selected.isAmountFixed && selected.amount !== expected) ||
    selected.metadata?.customFields?.some((f) => f.required !== false || f.validation)
  )
    throw new ConnectError(
      'product',
      'The selected stamp duty product requires review of its currency, amount or custom fields.'
    );
  const result = await request(
    '/biller/initiate',
    z.object({ amount, paymentIdentifier: id, rrr }),
    {
      billPaymentProductId: productId,
      amount: expected,
      paymentIdentifier: orderId,
      name: payer.payerName,
      email: payer.payerEmail,
      phoneNumber: payer.payerPhone,
      customerId: payer.payerEmail,
      metadata: { customFields: [] },
    }
  );
  if (result.amount !== expected || result.paymentIdentifier !== orderId)
    throw new ConnectError(
      'mismatch',
      'The invoice amount or reference differs from the order. Reconcile before paying.'
    );
  return result.rrr;
}

export async function lookupConnectDuty(reference: string, service: string) {
  if (!rrr.safeParse(reference).success) throw invalid();
  const result = await request(
    '/biller/lookup/' + reference,
    z.object({
      rrr,
      billerId: id,
      productName: label,
      billPaymentProductId: id.optional(),
      paymentIdentifier: id,
      amount,
      rrrAmount: amount,
      currency: z.literal('NGN'),
      status: label,
    })
  );
  const [billerId, productId] = service.split(':');
  if (
    result.rrr !== reference ||
    result.billerId !== billerId ||
    !isStampProduct(result.productName) ||
    (result.billPaymentProductId && result.billPaymentProductId !== productId) ||
    result.amount !== result.rrrAmount
  )
    throw new ConnectError('mismatch', 'Remita invoice details differ from this stamp duty order.');
  const status = result.status.toUpperCase();
  return {
    paid: ['PAID', 'SUCCESSFUL'].includes(status),
    failed: status === 'FAILED',
    orderId: result.paymentIdentifier,
    amount: result.amount,
    transactionId: reference,
  };
}
