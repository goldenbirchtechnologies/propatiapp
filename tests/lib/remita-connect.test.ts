import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { discoverRemita } from '@/lib/remita/discovery';
import {
  connectService,
  getBillerProducts,
  initiateConnectDuty,
  lookupConnectDuty,
  queryConnectVending,
  remitaPrepaidProductCode,
  validateConnectMeter,
  vendConnectElectricity,
} from '@/lib/remita/connect';
import { POST as discover } from '@/app/api/admin/remita/discover/route';
import { POST as webhook } from '@/app/api/webhook/remita/route';
import { paymentMode } from '@/lib/stamp-duty';
const auth = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api-auth', () => ({ withAuth: auth }));
const demo = 'https://api-gateway.remitademo.net';
const key = 'sk_test_fixture+-/abc';
const ok = (data: unknown) => Response.json({ status: '00', data });
const tax = { billerId: 'T1', billerName: 'Test Revenue Service' };
const product = {
  billPaymentProductId: 'P1',
  billPaymentProductName: 'Stamp Duty on Leases',
  currency: 'NGN',
  isAmountFixed: false,
};
const payer = { payerName: 'Example', payerEmail: 'demo@example.com', payerPhone: '00000000000' };
const rrr = '123456789012';
const request = () =>
  new NextRequest('http://localhost/api/admin/remita/discover', { method: 'POST' });

describe('RemitaConnect demo', () => {
  beforeEach(() => {
    vi.stubEnv('REMITA_CONNECT_BASE_URL', demo);
    vi.stubEnv('REMITA_API_SECRET_KEY', key);
    vi.stubEnv('REMITA_MERCHANT_ID', '');
    vi.stubEnv('REMITA_MOCK', 'false');
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    auth.mockReset();
  });
  it('restricts catalogue lookups to admins', async () => {
    auth.mockResolvedValue(NextResponse.json({}, { status: 403 }));
    const req = request();
    expect((await discover(req)).status).toBe(403);
    expect(auth).toHaveBeenCalledWith(req, ['admin']);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('distinguishes rejected access from empty catalogues without exposing keys or response text', async () => {
    auth.mockResolvedValue({ user: { role: 'admin' } });
    vi.mocked(fetch).mockImplementation(async () => new Response(key, { status: 401 }));
    const response = await discover(request());
    expect(response.status).toBe(502);
    const report = await response.json();
    expect(report.stampDuty.error).toMatchObject({ reason: 'authentication', httpStatus: 401 });
    expect(report.electricity.ok).toBe(false);
    expect(JSON.stringify(report)).not.toContain(key);
  });
  it('reports Remita status 06 as an IP whitelist rejection', async () => {
    auth.mockResolvedValue({ user: { role: 'admin' } });
    vi.mocked(fetch).mockImplementation(async () =>
      Response.json({
        status: '06',
        message: 'IpAddress 192.168.10.87 has no access to this resource',
        data: null,
      })
    );
    const report = await discover(request());
    expect(report.status).toBe(502);
    expect(await report.json()).toMatchObject({
      stampDuty: {
        error: {
          reason: 'authentication',
          gatewayStatus: '06',
          message: expect.stringContaining('no access'),
        },
      },
    });
  });
  it('uses the tax category as well as names and follows electricity product pagination', async () => {
    vi.mocked(fetch).mockImplementation(async (url, options) => {
      const u = new URL(String(url));
      expect(u.origin).toBe(demo);
      expect(options).toMatchObject({
        method: 'GET',
        headers: { secretKey: key },
        redirect: 'error',
        cache: 'no-store',
      });
      expect(u.href).not.toContain(key);
      if (u.pathname.endsWith('/get-billers'))
        return ok([tax, { billerId: 'other', billerName: 'Rail' }]);
      if (u.pathname.endsWith('/get-categories'))
        return ok([{ categoryId: 8, categoryName: 'Taxes, Internal and Inland Revenue' }]);
      if (u.pathname.endsWith('/get-biller-by-category/8'))
        return ok([tax, { billerId: 'T2', billerName: 'State Treasury' }]);
      if (u.pathname.endsWith('/T1/products'))
        return ok({
          billerId: 'T1',
          products: [
            product,
            { ...product, billPaymentProductId: 'X', billPaymentProductName: 'Annual licence' },
          ],
        });
      if (u.pathname.endsWith('/T2/products'))
        return ok({
          billerId: 'T2',
          products: [
            {
              ...product,
              billPaymentProductName: 'STAMP DUTIES',
              metadata: { customFields: [{ variable_name: 'TIN', required: true }] },
            },
          ],
        });
      if (u.pathname.endsWith('/vending/categories'))
        return ok({ totalPage: 1, items: [{ id: 1, code: 'electricity', name: 'Electricity' }] });
      if (u.pathname.endsWith('/vending/providers/category/1'))
        return ok([{ code: 'eko', name: 'Sample provider' }]);
      if (u.pathname.endsWith('/vending/products')) {
        expect(u.searchParams.get('provider')).toBe('eko');
        const second = u.searchParams.get('page') === '1';
        return ok({
          totalPage: 2,
          items: [
            {
              code: second ? '002' : '001',
              name: second ? 'Postpaid' : 'Prepaid',
              countryCode: 'NGA',
            },
          ],
        });
      }
      throw Error('Unexpected request');
    });
    const report = await discoverRemita();
    expect(report.stampDuty).toMatchObject({
      ok: true,
      data: {
        failures: [],
        billers: [
          { billerId: 'T1', services: [{ id: 'P1' }] },
          { billerId: 'T2', services: [{ requiredFields: ['TIN'] }] },
        ],
      },
    });
    expect(report.electricity).toMatchObject({
      ok: true,
      data: { providers: [{ products: [{ code: '001' }, { code: '002' }] }] },
    });
    expect(fetch).toHaveBeenCalledTimes(9);
  });
  it('keeps electricity results when a biller lookup returns a landing page', async () => {
    vi.mocked(fetch).mockImplementation(async (url) =>
      String(url).includes('vending')
        ? ok({ totalPage: 0, items: [] })
        : new Response('<html>Home</html>')
    );
    const result = await discoverRemita();
    expect(result.stampDuty.ok).toBe(false);
    expect(result.electricity).toMatchObject({ ok: true, data: { providers: [] } });
  });
  it('refuses production, unexpected origins and path traversal before sending credentials', async () => {
    await expect(getBillerProducts('../bad')).rejects.toMatchObject({ reason: 'product' });
    vi.stubEnv('REMITA_CONNECT_BASE_URL', demo + '.example.com');
    await expect(getBillerProducts('t1')).rejects.toMatchObject({ reason: 'configuration' });
    vi.stubEnv('REMITA_CONNECT_BASE_URL', demo);
    vi.stubEnv('NODE_ENV', 'production');
    expect(paymentMode()).toBeNull();
    await expect(getBillerProducts('t1')).rejects.toMatchObject({ reason: 'configuration' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('keeps reviewed product IDs separate by authority and blocks the legacy webhook', async () => {
    vi.stubEnv('REMITA_CONNECT_STAMP_SIRS_OGUN', 'T1:P1');
    vi.stubEnv('REMITA_CONNECT_STAMP_LIRS', '');
    expect(connectService('SIRS', 'Ogun')).toBe('T1:P1');
    expect(connectService('LIRS', 'Lagos')).toBe('');
    expect((await webhook(request())).status).toBe(503);
  });
  it.each([
    { currency: 'USD' },
    { isAmountFixed: true, amount: 5 },
    { billPaymentProductName: 'Rent' },
    { metadata: { customFields: [{ variable_name: 'TIN', required: true }] } },
  ])('blocks unsupported products before creating an invoice', async (fields) => {
    vi.mocked(fetch).mockResolvedValueOnce(
      ok({ billerId: 'T1', products: [{ ...product, ...fields }] })
    );
    await expect(initiateConnectDuty('T1:P1', 'ORDER', 100, payer)).rejects.toMatchObject({
      reason: 'product',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('checks the invoice status inside the response and verifies biller identity', async () => {
    const data = {
      rrr,
      billerId: 'T1',
      amount: 100,
      rrrAmount: 100,
      currency: 'NGN',
      productName: 'Stamp Duty',
      paymentIdentifier: 'ORDER',
      status: 'PROCESSING',
    };
    vi.mocked(fetch)
      .mockResolvedValueOnce(ok(data))
      .mockResolvedValueOnce(ok({ ...data, status: 'PAID', billerId: 'other' }));
    expect((await lookupConnectDuty(rrr, 'T1:P1')).paid).toBe(false);
    await expect(lookupConnectDuty(rrr, 'T1:P1')).rejects.toMatchObject({ reason: 'mismatch' });
  });
  it('uses the reviewed prepaid product and preserves Remita vending references', async () => {
    expect(remitaPrepaidProductCode('Ikeja')).toBe('103');
    vi.mocked(fetch)
      .mockResolvedValueOnce(ok({ productCode: '103', accountNumber: '45702044269', name: 'Test Customer', minAmount: 500 }))
      .mockResolvedValueOnce(ok({ productCode: '103', amount: 1000, token: '1234-5678', unit: '10.5', clientReference: 'ORDER-1' }))
      .mockResolvedValueOnce(ok({ productCode: '103', amount: 1000, token: '1234-5678', unit: '10.5', clientReference: 'ORDER-1' }));
    await expect(validateConnectMeter('103', '45702044269')).resolves.toMatchObject({ accountNumber: '45702044269' });
    await expect(vendConnectElectricity({ productCode: '103', clientReference: 'ORDER-1', amount: 1000, accountNumber: '45702044269' })).resolves.toMatchObject({ token: '1234-5678' });
    await expect(queryConnectVending('ORDER-1')).resolves.toMatchObject({ clientReference: 'ORDER-1' });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body))).toMatchObject({ productCode: '103', clientReference: 'ORDER-1', data: { accountNumber: '45702044269' } });
  });
});
