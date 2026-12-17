import { createHash } from 'node:crypto';
import { POST as remita } from '@/app/api/webhook/remita/route';
import { POST as initiate } from '@/app/api/stamp-duty/initiate/route';
import { POST as verify } from '@/app/api/stamp-duty/verify/route';
import { POST as attach } from '@/app/api/stamp-duty/certificate/route';
import { GET as verifyProof } from '@/app/api/stamp-duty/verify/[hash]/route';
import { GET as stamped } from '@/app/api/stamp-duty/download/route';
import { GET as dutyQuote } from '@/app/api/stamp-duty/quote/route';
import { GET as invitations } from '@/app/api/agreements/invitations/route';
import { verifySignature } from '@/lib/signature';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { prisma } from '@/lib/prisma';
import { generatedPdf, preparePdf, stampPdf } from '@/lib/agreements/signing-pdf';
import { POST as create } from '@/app/api/agreements/route';
import { POST as upload } from '@/app/api/agreements/upload/route';
import {
  GET as read,
  PATCH as configure,
  POST as sign,
} from '@/app/api/agreements/[id]/sign/route';
import { POST as workflow } from '@/app/api/agreements/[id]/workflow/route';
import { GET as download } from '@/app/api/agreements/[id]/pdf/route';
const actor = vi.hoisted(() => ({
  user: {} as { id: string; role: string; fullName: string; email: string },
}));
vi.mock('@/lib/api-auth', () => ({ withAuth: async () => actor }));
vi.mock('@/lib/auth', () => ({ getRoleRedirectPath: (role: string) => '/dashboard/' + role }));
vi.mock('@/lib/notification-service', () => ({
  notificationService: { notifyUsersForEvent: vi.fn().mockResolvedValue(null) },
}));
vi.mock('@/lib/prisma', async () => {
  const { PrismaClient } = await import('@prisma/client');
  return {
    prisma: new PrismaClient({ datasourceUrl: 'postgresql://postgres@127.0.0.1:56743/postgres' }),
  };
});

it('retains source pages and applies a visible typed signature', async () => {
  const input = await generatedPdf('<h1>Tenancy</h1><p>Annual rent ₦3,600,000</p>');
  const { bytes, fields } = await preparePdf(input, 'test', [
    { name: 'Ada Okafor', role: 'Landlord' },
  ]);
  const result = await stampPdf(bytes, fields[0], 'type', 'Ada Okafor', new Date());
  expect((await PDFDocument.load(result)).getPageCount()).toBe(2);
  expect(result.length).toBeGreaterThan(bytes.length);
  await expect(
    stampPdf(bytes, fields[0], 'upload', 'data:image/png;base64,aaa', new Date())
  ).rejects.toThrow();
});

describe.skipIf(process.env.AGREEMENT_TEST_DB !== 'local')(
  'isolated agreement signing database',
  () => {
    afterAll(() => prisma.$disconnect());
    it.each(['upload', 'template', 'key_handover', 'lower_rent', 'connect_demo'])(
      'reviews and signs a complete agreement from %s',
      async (kind) => {
        const connect = kind === 'connect_demo';
        const uploaded = kind === 'upload';
        const handover = kind === 'key_handover';
        const key = randomUUID();
        const accounts = await Promise.all(
          (['landlord', 'tenant', 'tenant', 'tenant'] as const).map((role, i) =>
            prisma.user.create({
              data: {
                role,
                fullName: ['Ada Okafor', 'Tobi Bello', 'Bisi Aina', 'Ola Cole'][i],
                email: i + key + '@example.com',
                clerkId: i + key,
              },
            })
          )
        );
        const owner = accounts[0];
        actor.user = owner;
        const listing = await prisma.listing.create({
          data: {
            ownerId: owner.id,
            listingType: 'rent',
            price: 3600000,
            title: 'Palm Court 4B',
            address: 'Palm Court Drive',
            area: 'Lekki',
          },
        });
        const req = (body?: unknown) =>
          new NextRequest(
            'http://localhost/api/agreements',
            body
              ? { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) }
              : {}
          );
        let sourceDocumentId;
        if (uploaded) {
          const pdf = await PDFDocument.create();
          pdf.addPage([370, 600]).drawText('Original signed lease');
          pdf.addPage([410, 500]);
          const form = new FormData();
          form.append(
            'file',
            new File([new Uint8Array(await pdf.save())], 'original.pdf', {
              type: 'application/pdf',
            })
          );
          const result = await upload(req(form));
          expect(result.status, await result.clone().text()).toBe(201);
          sourceDocumentId = (await result.json()).document.id;
        }
        const created = await create(
          req({
            listingId: listing.id,
            tenantId: accounts[1].id,
            type: 'rental',
            rentPeriod: 'annually',
            rentAmount: kind === 'lower_rent' ? 950000 : 3600000,
            startDate: '2027-01-01T00:00:00.000Z',
            endDate: '2027-12-31T00:00:00.000Z',
            creationMethod: uploaded ? 'upload' : 'template',
            ...(handover
              ? { agreementTypeId: kind, templateVars: { details: { itemsOrKeys: 'Three keys' } } }
              : {}),
            sourceDocumentId,
          })
        );
        expect(created.status, await created.clone().text()).toBe(201);
        const id = (await created.json()).data.id;
        const params = { params: Promise.resolve({ id }) };
        const state = async () => {
          const r = await read(req(), params);
          expect(r.status, await r.clone().text()).toBe(200);
          return r.json();
        };
        const draft = await state();
        const change = await configure(
          req({
            hash: draft.hash,
            additional: [{ role: 'Guarantor', email: accounts[2].email }],
            positions: [{ x: 0.3, y: 0.53, width: 0.25, height: 0.09, page: 1 }],
            sequential: uploaded,
          }),
          params
        );
        expect(change.status, await change.clone().text()).toBe(200);
        const prepared = await state();
        if (handover) expect(prepared.signers[0].role).toBe('Person releasing access');
        for (const action of handover
          ? ['submit_review', 'issue']
          : ['submit_review', 'approve', 'issue']) {
          const res = await workflow(req({ action, hash: prepared.hash }), params);
          expect(res.status, await res.clone().text()).toBe(200);
        }
        expect((await download(req(), params)).status).toBe(409);
        const first = await state();
        const linked = await invitations(req());
        expect((await linked.json()).some((item: { id: string }) => item.id === id)).toBe(true);
        const frozen = await configure(
          req({ hash: first.hash, additional: [], positions: [], sequential: true }),
          params
        );
        expect(frozen.status).toBe(403);
        expect(first.signers).toHaveLength(3);
        actor.user = accounts[3];
        expect((await read(req(), params)).status).toBe(403);
        actor.user = accounts[1];
        expect((await state()).canSign).toBe(!uploaded);
        const draw = await sharp(
          Buffer.from(
            '<svg width="220" height="75"><path d="M10 60L90 10L65 55L210 34" fill="none" stroke="navy" stroke-width="4"/></svg>'
          )
        )
          .png()
          .toBuffer();
        const data = 'data:image/png;base64,' + draw.toString('base64');
        const submit = (hash: string, method: string, signature: string) =>
          sign(req({ hash, method, signature, consentGiven: true }), params);
        if (uploaded) expect((await submit(first.hash, 'draw', data)).status).toBe(409);
        actor.user = owner;
        expect((await submit(first.hash, 'type', 'Someone Else')).status).toBe(400);
        const attempts = await Promise.all([
          submit(first.hash, 'type', owner.fullName),
          submit(first.hash, 'type', owner.fullName),
        ]);
        expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
        for (const i of [1, 2]) {
          actor.user = accounts[i];
          expect((await submit(first.hash, 'draw', data)).status).toBe(409);
          const current = await state();
          expect(current.canSign).toBe(true);
          const res = await submit(current.hash, i === 1 ? 'draw' : 'upload', data);
          expect(res.status, await res.clone().text()).toBe(200);
        }
        let last: Buffer | undefined;
        for (const user of accounts.slice(0, 3)) {
          actor.user = user;
          const res = await download(req(), params);
          expect(res.status).toBe(200);
          const bytes = Buffer.from(await res.arrayBuffer());
          if (last) expect(last.equals(bytes)).toBe(true);
          last = bytes;
          const doc = await PDFDocument.load(bytes);
          if (uploaded) expect(doc.getPages().map((p) => p.getWidth())).toEqual([370, 410, 595]);
          expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
        }
        const proofs = await prisma.agreementSignature.findMany({
          where: { agreementId: id },
          orderBy: { signedAt: 'asc' },
        });
        expect(proofs).toHaveLength(3);
        expect(await prisma.rentSchedule.count({ where: { agreementId: id } })).toBe(
          handover ? 0 : 1
        );
        expect(proofs[2].documentHash).toBe(proofs[1].checksum);
        expect(await verifySignature(proofs[2].id)).toBe(true);
        actor.user = owner;
        expect((await workflow(req({ action: 'issue' }), params)).status).toBe(409);
        const query = () =>
          new NextRequest('http://localhost/api/stamp-duty/quote?agreementId=' + id);
        vi.stubEnv('REMITA_MOCK', uploaded ? 'true' : 'false');
        vi.stubEnv('REMITA_MERCHANT_ID', 'demo-merchant');
        vi.stubEnv('REMITA_API_KEY', 'fake-key');
        vi.stubEnv('REMITA_BASE_URL', 'https://login.remita.net');
        vi.stubEnv('REMITA_SERVICE_TYPE_LIRS', 'demo-service');
        vi.stubEnv('REMITA_LIVE_ENABLED', 'true');
        if (connect) {
          vi.stubEnv('REMITA_MERCHANT_ID', '');
          vi.stubEnv('REMITA_CONNECT_BASE_URL', 'https://api-gateway.remitademo.net');
          vi.stubEnv('REMITA_API_SECRET_KEY', 'sk_test_fixture');
          vi.stubEnv('REMITA_CONNECT_STAMP_LIRS', 'demo-tax:tenant-duty');
        }
        const reference = String(Math.floor(1e11 + Math.random() * 8e11));
        let orderId = '',
          amount = 1;
        const gateway = vi.fn(async (url: string, options: RequestInit) => {
          if (connect) {
            expect(new URL(url).hostname).toBe('api-gateway.remitademo.net');
            const respond = (data: unknown) => Response.json({ status: '00', data });
            if (url.endsWith('/biller/demo-tax/products'))
              return respond({
                billerId: 'demo-tax',
                products: [
                  {
                    billPaymentProductId: 'tenant-duty',
                    billPaymentProductName: 'Tenancy stamp duties',
                    currency: 'NGN',
                    isAmountFixed: false,
                  },
                ],
              });
            if (url.endsWith('/biller/initiate')) {
              const body = JSON.parse(options.body as string);
              orderId = body.paymentIdentifier;
              expect(body.billPaymentProductId).toBe('tenant-duty');
              return respond({ rrr: reference, amount: body.amount, paymentIdentifier: orderId });
            }
            expect(url.endsWith('/biller/lookup/' + reference)).toBe(true);
            return respond({
              rrr: reference,
              amount,
              rrrAmount: amount,
              currency: 'NGN',
              status: 'PAID',
              paymentIdentifier: orderId,
              billerId: 'demo-tax',
              productName: 'Tenancy stamp duties',
            });
          }
          if (url.endsWith('paymentinit')) {
            const body = JSON.parse(options.body as string);
            orderId = body.orderId;
            expect(body.amount).toBe('28080.00');
            return new Response('jsonp(' + JSON.stringify({ RRR: reference }) + ')');
          }
          const token = createHash('sha512')
            .update(reference + 'fake-key' + 'demo-merchant')
            .digest('hex');
          expect(url.endsWith('/' + reference + '/' + token + '/status.reg')).toBe(true);
          return Response.json({ RRR: reference, orderId, status: '00', amount });
        });
        vi.stubGlobal('fetch', gateway);
        try {
          const quote = await dutyQuote(query());
          expect(quote.status, await quote.clone().text()).toBe(200);
          const q = (await quote.json()).data;
          if (handover || kind === 'lower_rent') {
            expect(q.canPay).toBe(false);
            expect(q.issue).toContain('individual assessment');
          } else {
            expect(q).toMatchObject({ amount: 28080, months: 12, canPay: true });
            const start = () => initiate(req({ agreementId: id, amount: q.amount, hash: q.hash }));
            actor.user = accounts[2];
            expect((await start()).status).toBe(403);
            actor.user = owner;
            const changed = await initiate(req({ agreementId: id, amount: 1, hash: q.hash }));
            expect(changed.status).toBe(409);
            const init = await start();
            expect(init.status, await init.clone().text()).toBe(200);
            const { rrr } = (await init.json()).data;
            expect((await (await start()).json()).data.rrr).toBe(rrr);
            expect(gateway).toHaveBeenCalledTimes(uploaded ? 0 : connect ? 2 : 1);
            expect((await stamped(query())).status).toBe(404);
            const check = (simulate = false) => verify(req({ agreementId: id, rrr, simulate }));
            expect((await verify(req({ agreementId: id, rrr: 'wrong' }))).status).toBe(409);
            if (uploaded) {
              expect((await (await check()).json()).data.status).toBe('payment_pending');
              expect((await check(true)).status).toBe(200);
            } else if (connect) {
              expect(q.mode).toBe('connect-demo');
              expect((await check(true)).status).toBe(403);
              expect((await check()).status).toBe(409);
              amount = 28080;
              expect((await check()).status).toBe(200);
            } else {
              expect((await check(true)).status).toBe(403);
              expect((await check()).status).toBe(409);
              const raw = JSON.stringify({ data: { RRR: rrr, status: 'paid' } });
              const webhook = (signature: string) =>
                remita(
                  new NextRequest('http://localhost/api/webhook/remita', {
                    method: 'POST',
                    body: raw,
                    headers: { 'x-remita-signature': signature },
                  })
                );
              expect((await webhook('bad')).status).toBe(401);
              const signature = createHash('sha512')
                .update(raw + 'fake-key')
                .digest('hex');
              expect((await webhook(signature)).status).toBe(409);
              amount = 28080;
              expect((await webhook(signature)).status).toBe(200);
              expect((await webhook(signature)).status).toBe(200);
              expect((await (await check()).json()).data.status).toBe('paid');
              expect((await stamped(query())).status).toBe(404);
              const f = new FormData();
              f.append('agreementId', id);
              f.append('confirmed', 'yes');
              f.append('number', 'TEST-' + key);
              f.append('rrr', rrr);
              f.append('file', new File(['invalid'], 'bad.pdf'));
              expect((await attach(req(f))).status).toBe(403);
              actor.user = { ...accounts[3], role: 'admin' };
              expect((await attach(req(f))).status).toBe(400);
              const certificate = await generatedPdf('<h1>Test certificate ' + key + '</h1>');
              f.set(
                'file',
                new File([new Uint8Array(certificate)], 'certificate.pdf', {
                  type: 'application/pdf',
                })
              );
              const attached = await attach(req(f));
              expect(attached.status, await attached.clone().text()).toBe(200);
              const cert = await stamped(new NextRequest(query().url + '&file=certificate'));
              expect(Buffer.from(await cert.arrayBuffer()).equals(certificate)).toBe(true);
            }
            actor.user = owner;
            const issued = (await (await dutyQuote(query())).json()).data;
            expect(issued.status).toBe('issued');
            const lookup = () =>
              verifyProof(query(), { params: Promise.resolve({ hash: issued.proof }) });
            expect(await (await lookup()).json()).toMatchObject({
              sample: uploaded || connect,
              verified: !uploaded && !connect,
            });
            for (const user of accounts.slice(0, 3)) {
              actor.user = user;
              const result = await stamped(query());
              expect(result.status).toBe(200);
              const doc = await PDFDocument.load(await result.arrayBuffer());
              expect(doc.getPageCount()).toBe((await PDFDocument.load(last!)).getPageCount() + 2);
              expect(
                Buffer.from(await (await download(req(), params)).arrayBuffer()).equals(last!)
              ).toBe(true);
            }
            actor.user = accounts[3];
            expect((await stamped(query())).status).toBe(403);
            await prisma.stampDutyEvidence.update({
              where: { proofKey: issued.proof },
              data: { stampedPdf: Buffer.from('damaged') },
            });
            expect((await lookup()).status).toBe(404);
            actor.user = owner;
            expect((await stamped(query())).status).toBe(404);
          }
        } finally {
          vi.unstubAllEnvs();
          vi.unstubAllGlobals();
          actor.user = owner;
        }
        await prisma.agreementSigningFile.update({
          where: { agreementId: id },
          data: { current: Buffer.from('tampered') },
        });
        expect((await download(req(), params)).status).toBe(409);
        actor.user = accounts[3];
        expect((await download(req(), params)).status).toBe(403);
      },
      45000
    );
  }
);
