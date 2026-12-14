import { getAppUrl } from '@/lib/urls';

import axios, { AxiosInstance } from 'axios';
import { computeFees } from './fees';
import { createHmac } from 'crypto';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_BASE_URL = 'https://api.paystack.co';

// Values shipped in .env.example — treated as "not configured" rather than a
// working key, so a copied template never looks like a live integration.
const PLACEHOLDER_KEYS = new Set(['sk_test_your_key', 'sk_live_your_key', 'your_api_key_here', 'sk_test_xxx']);
const isPlaceholder = (key: string | undefined): boolean =>
  !key || key.trim().length === 0 || PLACEHOLDER_KEYS.has(key.trim());

export interface InitializePaymentParams {
  email: string;
  amount: number;
  reference: string;
  metadata: Record<string, unknown>;
  callback_url?: string;
  channels?: string[];
}

export interface InitializePaymentResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

export interface VerifyPaymentResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    domain: string;
    status: 'success' | 'failed' | 'abandoned';
    reference: string;
    amount: number;
    message: string | null;
    gateway_response: string;
    paid_at: string;
    created_at: string;
    channel: string;
    currency: string;
    ip_address: string;
    metadata: Record<string, unknown>;
    fees: number;
    customer: {
      id: number;
      email: string;
      customer_code: string;
    };
    authorization: {
      authorization_code: string;
      bin: string;
      last4: string;
      exp_month: string;
      exp_year: string;
      channel: string;
      card_type: string;
      bank: string;
      country_code: string;
      brand: string;
      reusable: boolean;
      signature: string;
    };
  };
}

export interface TransferRecipientParams {
  name: string;
  account_number: string;
  bank_code: string;
  type?: 'nuban';
  currency?: string;
}

export interface TransferRecipientResponse {
  status: boolean;
  message: string;
  data: {
    recipient_code: string;
    type: string;
    name: string;
    details: {
      account_number: string;
      account_name: string;
      bank_code: string;
      bank_name: string;
    };
  };
}

export interface InitiateTransferParams {
  amount: number;
  recipient: string;
  reference: string;
  reason?: string;
  source?: 'balance';
}

export interface InitiateTransferResponse {
  status: boolean;
  message: string;
  data: {
    transfer_code: string;
    reference: string;
    status: 'pending' | 'success' | 'failed';
    amount: number;
    recipient: string;
    reason: string;
    currency?: string;
  };
}

export interface VerifyTransferResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    transfer_code: string;
    reference: string;
    status:
      | 'pending'
      | 'success'
      | 'failed'
      | 'reversed'
      | 'otp'
      | 'abandoned'
      | 'blocked'
      | 'rejected'
      | 'received';
    amount: number;
    recipient: string;
    reason?: string;
    currency?: string;
    created_at?: string;
    updated_at?: string;
  };
}

export interface CreateCustomerParams {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  /**
   * Bank Verification Number. Required before Paystack will issue a dedicated
   * virtual account in live mode — pass the BVN the identity provider verified,
   * never one the user merely typed.
   */
  bvn?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateCustomerResponse {
  status: boolean;
  message: string;
  data: {
    customer_code: string;
    email: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    metadata?: Record<string, unknown>;
  };
}

export interface DedicatedAccountResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    account_number: string;
    account_name: string;
    bank: {
      id: number;
      name: string;
      slug: string;
    };
    assigned: boolean;
    currency: string;
    active: boolean;
    /** Present on accounts Paystack has flagged for a minimum balance. */
    collectBelow?: number;
    customer: {
      id: number;
      customer_code: string;
    };
  };
}

export interface AssignDedicatedAccountResponse {
  status: boolean;
  message: string;
  data?: DedicatedAccountResponse['data'];
}

export interface CreateSubaccountParams {
  /** Trading name shown on splits and settlement reports. */
  business_name: string;
  settlement_bank: string;
  account_number: string;
  /** Percent of each split that stays with the platform. */
  percentage_charge: number;
  description?: string;
  primary_contact_email?: string;
  primary_contact_name?: string;
  primary_contact_phone?: string;
  metadata?: Record<string, unknown>;
}

export interface SubaccountResponse {
  status: boolean;
  message: string;
  data: {
    subaccount_code: string;
    business_name: string;
    settlement_bank: string | { id: number; name: string; slug: string };
    account_number: string | null;
    percentage_charge: number;
    active: boolean;
    currency: string;
    is_verified?: boolean;
  };
}

/** Error carrying Paystack's own message and HTTP status, so callers can surface the real reason. */
export class PaystackApiError extends Error {
  readonly status?: number;
  readonly paystackMessage?: string;

  constructor(message: string, options?: { status?: number; paystackMessage?: string }) {
    super(message);
    this.name = 'PaystackApiError';
    this.status = options?.status;
    this.paystackMessage = options?.paystackMessage;
  }
}

class PaystackClient {
  private client: AxiosInstance;
  private secretKey: string;
  private allowMock: boolean;

  constructor() {
    this.secretKey = isPlaceholder(PAYSTACK_SECRET_KEY) ? '' : (PAYSTACK_SECRET_KEY as string).trim();
    // Mock responses are a local-development convenience only. In production a
    // missing key must fail loudly — silently returning a fake "success" would
    // mark unpaid rent as settled.
    this.allowMock = process.env.NODE_ENV !== 'production';
    if (!this.secretKey && process.env.NODE_ENV !== 'test') {
      const msg =
        '[Paystack] PAYSTACK_SECRET_KEY is not configured. ' +
        (this.allowMock ? 'Falling back to MOCK responses (development only).' : 'Payments will fail.');
      console.warn(msg);
    }
    this.client = axios.create({
      baseURL: PAYSTACK_BASE_URL,
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
    });
  }

  isConfigured(): boolean {
    return this.secretKey.length > 0;
  }

  /** True when the client will return synthetic responses instead of calling Paystack. */
  isMockMode(): boolean {
    return !this.isConfigured() && this.allowMock;
  }

  private unavailable(operation: string): never {
    throw new Error(
      `Paystack is not configured: cannot ${operation}. Set PAYSTACK_SECRET_KEY to a live or test secret key.`
    );
  }

  /** Turns an axios failure into an error that keeps Paystack's own explanation. */
  private failure(operation: string, error: unknown): PaystackApiError {
    const response = (error as { response?: { status?: number; data?: { message?: string } } })?.response;
    // Axios errors contain the Authorization header and can include bank details.
    console.error(`[Paystack] ${operation} failed`, response?.status ?? 'network error');
    const paystackMessage = response?.data?.message;
    return new PaystackApiError(
      paystackMessage
        ? `Paystack: ${paystackMessage}`
        : `Failed to ${operation}. Please try again.`,
      { status: response?.status, paystackMessage }
    );
  }

  async initializePayment(params: InitializePaymentParams): Promise<InitializePaymentResponse> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('initialize payment');
      return this.mockInitializePayment(params);
    }
    try {
      const response = await this.client.post('/transaction/initialize', {
        email: params.email,
        amount: params.amount,
        reference: params.reference,
        metadata: params.metadata,
        callback_url: params.callback_url,
        channels: params.channels || ['card', 'bank', 'ussd', 'bank_transfer'],
      }, { timeout: 15000 });
      return response.data;
    } catch (error) {
      throw this.failure('initialize payment', error);
    }
  }

  async verifyPayment(reference: string): Promise<VerifyPaymentResponse> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('verify payment');
      return this.mockVerifyPayment(reference);
    }
    try {
      const response = await this.client.get(`/transaction/verify/${reference}`, { timeout: 15000 });
      return response.data;
    } catch (error) {
      throw this.failure('verify payment', error);
    }
  }

  async createCustomer(params: CreateCustomerParams): Promise<CreateCustomerResponse> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('create a customer');
      return this.mockCreateCustomer(params);
    }
    try {
      const response = await this.client.post('/customer', params);
      return response.data;
    } catch (error) {
      console.error('[Paystack] Create customer error:', error);
      throw new Error('Failed to create Paystack customer. Please try again.');
    }
  }

  /**
   * Issue a dedicated virtual account for a customer.
   *
   * `subaccount` routes collections into that subaccount's split, which is how
   * a DVA and a per-agent split coexist: the account number still belongs to the
   * user, but the money lands on the right ledger.
   *
   * Returns null rather than throwing when Paystack refuses (most often a
   * customer with no validated BVN, which it reports as a 400). Callers treat a
   * missing DVA as "not provisioned yet", not as a fatal error — KYC must not
   * fail because an account number could not be minted.
   */
  async createDedicatedAccount(
    customerCode: string,
    opts?: { subaccount?: string; preferredBank?: string; splitCode?: string }
  ): Promise<DedicatedAccountResponse | null> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('call Paystack');
      return this.mockDedicatedAccount(customerCode);
    }
    try {
      const response = await this.client.post('/dedicated_account', {
        customer: customerCode,
        currency: 'NGN',
        ...(opts?.preferredBank ? { preferred_bank: opts.preferredBank } : {}),
        ...(opts?.subaccount ? { subaccount: opts.subaccount } : {}),
        ...(opts?.splitCode ? { split_code: opts.splitCode } : {}),
      });
      return response.data;
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { message?: string } } })?.response;
      console.error(
        '[Paystack] Create dedicated account failed:',
        response?.status,
        response?.data?.message ?? error
      );
      // A refusal is a provisioning problem, not an outage: let the caller
      // record the customer and retry the account later.
      if (response?.status === 400 || response?.status === 422) return null;
      throw this.failure('create a dedicated account', error);
    }
  }

  /**
   * Assign a DVA through Paystack's compliance path. BVN is accepted only for
   * this one request and is never persisted by the client.
   */
  async assignDedicatedAccount(params: {
    email: string;
    first_name: string;
    last_name: string;
    phone: string;
    preferred_bank?: string;
    country: 'NG';
    account_number: string;
    bank_code: string;
    bvn: string;
    subaccount?: string;
  }): Promise<AssignDedicatedAccountResponse> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('assign a dedicated account');
      return { status: true, message: 'Dedicated account assignment started (MOCK).' };
    }
    try {
      const response = await this.client.post('/dedicated_account/assign', params);
      return response.data;
    } catch (error) {
      throw this.failure('assign a dedicated account', error);
    }
  }

  /**
   * Create a subaccount: a settlement destination that collects its share of
   * every split routed to it.
   */
  async createSubaccount(params: CreateSubaccountParams): Promise<SubaccountResponse | null> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('create a subaccount');
      return null;
    }
    try {
      const response = await this.client.post('/subaccount', params);
      return response.data;
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { message?: string } } })?.response;
      // Paystack rejects a subaccount whose account name does not match the
      // resolved bank account; that is the caller's input, not our outage.
      if (response?.status === 400 || response?.status === 422) {
        console.error('[Paystack] Subaccount rejected:', response.data?.message);
        return null;
      }
      throw this.failure('create a subaccount', error);
    }
  }

  async fetchSubaccount(subaccountCode: string): Promise<SubaccountResponse> {
    if (!this.isConfigured()) this.unavailable('fetch a subaccount');
    try {
      const response = await this.client.get(`/subaccount/${encodeURIComponent(subaccountCode)}`);
      return response.data;
    } catch (error) {
      throw this.failure('fetch a subaccount', error);
    }
  }

  async fetchDedicatedAccount(customerCode: string): Promise<DedicatedAccountResponse> {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('call Paystack');
      return this.mockDedicatedAccount(customerCode);
    }
    try {
      const response = await this.client.get(`/dedicated_account/${encodeURIComponent(customerCode)}`);
      return response.data;
    } catch (error) {
      console.error('[Paystack] Fetch dedicated account error:', error);
      if (!this.allowMock) throw error;
      return this.mockDedicatedAccount(customerCode);
    }
  }

  async getBalanceByCustomerCode(customerCode: string): Promise<{ available: number; raw?: Record<string, unknown> }> {
    if (!this.isConfigured()) return { available: 0 };
    try {
      const response = await this.client.get(`/dedicated_account/${encodeURIComponent(customerCode)}/balance`);
      const data = response.data as Record<string, unknown>;
      const node = (data?.data ?? data) as Record<string, unknown>;
      const available = Number(node?.available_balance ?? node?.balance ?? 0);
      return { available, raw: data };
    } catch (error) {
      // A balance read must never create a second dedicated account. Account
      // provisioning belongs to the explicit KYC/onboarding path.
      console.error('[Paystack] Dedicated account balance lookup failed:', error);
      return { available: 0 };
    }
  }

  // Legacy wrappers — kept for their looser signatures, but routed through the
  // guarded methods above so an unconfigured key fails loudly (or mocks in
  // development) instead of firing a bare request that Paystack answers 401.
  async initializeTransaction(data: {
    email: string;
    amount: number;
    reference?: string;
    callback_url?: string;
    metadata?: Record<string, unknown>;
    channels?: string[];
  }) {
    return this.initializePayment({
      email: data.email,
      amount: data.amount,
      reference: data.reference || this.generatePaymentReference(),
      metadata: data.metadata || {},
      callback_url: data.callback_url,
      channels: data.channels,
    });
  }

  async verifyTransaction(reference: string) {
    return this.verifyPayment(reference);
  }

  async createRefund(params: { transaction: string; amount?: number; currency?: string; customer_note?: string; merchant_note?: string; reference?: string }) {
    if (!this.isConfigured()) {
      if (!this.allowMock) this.unavailable('create a refund');
      return { status: true, message: 'Refund created (MOCK)', data: { status: 'pending', transaction: params.transaction } };
    }
    try {
      const response = await this.client.post('/refund', params);
      return response.data;
    } catch (error) {
      throw this.failure('create refund', error);
    }
  }

  async createTransfer(data: { source?: 'balance'; amount: number; recipient: string; reference?: string; reason?: string }) {
    if (!this.isConfigured()) this.unavailable('initiate a transfer');
    try {
      const response = await this.client.post('/transfer', data);
      return response.data;
    } catch (error) {
      throw this.failure('initiate a transfer', error);
    }
  }

  async createTransferRecipient(params: TransferRecipientParams): Promise<TransferRecipientResponse> {
    if (!this.isConfigured()) this.unavailable('create a transfer recipient');
    try {
      const response = await this.client.post('/transferrecipient', {
        type: params.type || 'nuban',
        name: params.name,
        account_number: params.account_number,
        bank_code: params.bank_code,
        currency: params.currency || 'NGN',
      }, { timeout: 15000 });
      return response.data;
    } catch (error) {
      throw this.failure('create a transfer recipient', error);
    }
  }

  async initiateTransfer(params: InitiateTransferParams): Promise<InitiateTransferResponse> {
    if (!this.isConfigured()) this.unavailable('initiate a transfer');
    try {
      const response = await this.client.post('/transfer', {
        source: params.source || 'balance',
        amount: params.amount,
        recipient: params.recipient,
        reason: params.reason || 'Escrow release',
        reference: params.reference,
      }, { timeout: 15000 });
      return response.data;
    } catch (error) {
      throw this.failure('initiate a transfer', error);
    }
  }

  /**
   * Retrieve the provider's authoritative transfer state.
   *
   * Callers must not treat a successful initiation response as settlement;
   * only webhooks or this verification result can move money in the ledger.
   */
  async fetchTransfer(reference: string): Promise<VerifyTransferResponse> {
    if (!this.isConfigured()) this.unavailable('verify a transfer');
    try {
      const response = await this.client.get(
        `/transfer/verify/${encodeURIComponent(reference)}`, { timeout: 15000 }
      );
      return response.data;
    } catch (error) {
      throw this.failure('verify a transfer', error);
    }
  }

  async listBanks(country = 'nigeria') {
    try {
      const response = await this.client.get('/bank', { params: { country }, timeout: 8000 });
      return response.data;
    } catch (error) {
      throw this.failure('list banks', error);
    }
  }

  async resolveAccountNumber(accountNumber: string, bankCode: string) {
    if (!this.isConfigured()) this.unavailable('resolve a bank account');
    try {
      const response = await this.client.get('/bank/resolve', {
        params: { account_number: accountNumber, bank_code: bankCode }, timeout: 10000,
      });
      return response.data;
    } catch (error) {
      throw this.failure('verify bank account', error);
    }
  }

  async createSubscription(data: { customer: string; plan: string; authorization?: string; start_date?: string }) {
    const response = await this.client.post('/subscription', data);
    return response.data;
  }

  async listSubscriptions(customer?: string) {
    const response = await this.client.get('/subscription', { params: { customer } });
    return response.data;
  }

  async cancelSubscription(subscriptionCode: string, token: string) {
    const response = await this.client.post('/subscription/disable', { code: subscriptionCode, token });
    return response.data;
  }

  async getCustomer(customerCode: string) {
    const response = await this.client.get(`/customer/${customerCode}`);
    return response.data;
  }

  async createPlan(data: { name: string; amount: number; interval: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'biannually' | 'annually'; description?: string }) {
    const response = await this.client.post('/plan', data);
    return response.data;
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    const hash = createHmac('sha512', this.secretKey).update(payload).digest('hex');
    return hash === signature;
  }

  // ========================================================================
  // MOCK METHODS FOR LOCAL DEVELOPMENT
  // ========================================================================
  private mockInitializePayment(params: InitializePaymentParams): InitializePaymentResponse {
    console.log('[Paystack Mock] Initialize payment:', params);
    const mockReference = params.reference || this.generatePaymentReference();
    return {
      status: true,
      message: 'Authorization URL created (MOCK)',
      data: {
        authorization_url: `${getAppUrl()}/mock-payment/${mockReference}`,
        access_code: `mock_access_${Date.now()}`,
        reference: mockReference,
      },
    };
  }

  private mockVerifyPayment(reference: string): VerifyPaymentResponse {
    console.log('[Paystack Mock] Verify payment:', reference);
    return {
      status: true,
      message: 'Verification successful (MOCK)',
      data: {
        id: Math.floor(Math.random() * 1000000),
        domain: 'test',
        status: 'success',
        reference,
        amount: 1000000,
        message: null,
        gateway_response: 'Successful (MOCK)',
        paid_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        channel: 'card',
        currency: 'NGN',
        ip_address: '127.0.0.1',
        metadata: {},
        fees: 1500,
        customer: { id: 123, email: 'test@example.com', customer_code: 'CUS_mock123' },
        authorization: {
          authorization_code: 'AUTH_mock',
          bin: '408408',
          last4: '4081',
          exp_month: '12',
          exp_year: '2025',
          channel: 'card',
          card_type: 'visa',
          bank: 'TEST Bank',
          country_code: 'NG',
          brand: 'visa',
          reusable: true,
          signature: 'SIG_mock',
        },
      },
    };
  }

  private mockCreateCustomer(params: CreateCustomerParams): CreateCustomerResponse {
    const code = `CUS_mock_${Date.now()}`;
    console.log('[Paystack Mock] Create customer:', params.email, '=>', code);
    return { status: true, message: 'Customer created (MOCK)', data: { customer_code: code, email: params.email, first_name: params.first_name, last_name: params.last_name, phone: params.phone, metadata: params.metadata } };
  }

  private mockDedicatedAccount(customerCode: string): DedicatedAccountResponse {
    console.log('[Paystack Mock] Dedicated account for:', customerCode);
    return {
      status: true,
      message: 'Dedicated account created (MOCK)',
      data: {
        id: Math.floor(Math.random() * 100000),
        account_number: `98${Math.floor(Math.random() * 1000000000)}`,
        account_name: 'MOCK USER',
        bank: { id: 1, name: 'Test Bank', slug: 'test-bank' },
        assigned: true,
        currency: 'NGN',
        active: true,
        customer: { id: Math.floor(Math.random() * 1000), customer_code: customerCode },
      },
    };
  }

  private mockCreateTransferRecipient(params: TransferRecipientParams): TransferRecipientResponse {
    console.log('[Paystack Mock] Transfer recipient:', params.name, params.account_number);
    return {
      status: true,
      message: 'Transfer recipient created (MOCK)',
      data: { recipient_code: `RCP_mock_${Date.now()}`, type: 'nuban', name: params.name, details: { account_number: params.account_number, account_name: params.name, bank_code: params.bank_code, bank_name: 'Test Bank' } },
    };
  }

  private mockInitiateTransfer(params: InitiateTransferParams): InitiateTransferResponse {
    console.log('[Paystack Mock] Initiate transfer:', params.reference);
    return {
      status: true,
      message: 'Transfer initiated (MOCK)',
      data: { transfer_code: `TRF_mock_${Date.now()}`, reference: params.reference, status: 'success', amount: params.amount, recipient: params.recipient, reason: params.reason || 'Escrow release' },
    };
  }

  private generatePaymentReference(): string {
    return `PROP_${Date.now()}_${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
  }
}

export const paystack = new PaystackClient();

export function calculatePlatformFee(amount: number, transactionType: string): number {
  const fees = computeFees(transactionType as any, amount, false);
  return fees.platformFee;
}

export function generatePaymentReference(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9).toUpperCase();
  return `PROP_${timestamp}_${random}`;
}

export function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

export function koboToNaira(kobo: number): number {
  return kobo / 100;
}

export type PaystackInitializeResponse = Awaited<ReturnType<typeof paystack.initializeTransaction>>;
export type PaystackVerifyResponse = Awaited<ReturnType<typeof paystack.verifyTransaction>>;
export type PaystackWebhookEvent = { event: string; data: Record<string, unknown>; };
