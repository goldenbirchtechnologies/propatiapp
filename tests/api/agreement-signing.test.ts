import { createHash } from 'node:crypto';
import { POST as remita } from '@/app/api/webhook/remita/route';
import { POST as initiate } from '@/app/api/stamp-duty/initiate/route';
import { POST as recordAssessment } from '@/app/api/stamp-duty/assessment/route';
import { POST as verification } from '@/app/api/agreements/[id]/sign/verification/route';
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
  sendEmail: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock('@/lib/email', () => ({ sendEmail: actor.sendEmail }));
vi.mock('@/lib/email/event-delivery', () => ({ sendBrandedEmailToUser: vi.fn().mockResolvedValue(null) }));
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
                emailVerified: true,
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
            price: kind === 'lower_rent' ? 950000 : 12000000,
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
            rentAmount: Number(listing.price),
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
        const verifySigner = async (hash: string) => {
          const started = await verification(req({ hash }), params);
          expect(started.status).toBe(200);
          const { challengeId } = (await started.json()).data;
          const message = actor.sendEmail.mock.lastCall?.[0];
          expect(message.to).toBe(actor.user.email);
          const code = message.text.match(/\b\d{6}\b/)?.[0];
          const confirmed = await verification(req({ hash, challengeId, code }), params);
          expect(confirmed.status).toBe(200);
          return (await confirmed.json()).data.verificationId as string;
        };
        let verificationId: string;
        const submit = (hash: string, method: string, signature: string) =>
          sign(req({ hash, method, signature, verificationId, consentGiven: true }), params);
        if (uploaded) expect((await verification(req({ hash: first.hash }), params)).status).toBe(409);
        actor.user = owner;
        expect((await submit(first.hash, 'type', owner.fullName)).status).toBe(400);
        verificationId = await verifySigner(first.hash);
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
          expect((await submit(current.hash, 'draw', data)).status).toBe(409);
          verificationId = await verifySigner(current.hash);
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
        expect(new Set(proofs.map(p => p.verificationId)).size).toBe(3);
        expect(await prisma.agreementSignatureChallenge.count({
          where: { agreementId: id, consumedAt: { not: null } },
        })).toBe(3);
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
        const gateway = vi.fn(async (url: string) => {
          if (connect) {
            expect(new URL(url).hostname).toBe('api-gateway.remitademo.net');
            const respond = (data: unknown) => Response.json({ status: '00', data });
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
          if (handover) {
            expect(q.canPay).toBe(false);
            expect(q.issue).toContain('individual assessment');
          } else if (kind === 'lower_rent') {
            expect(q).toMatchObject({ amount: 0, status: 'exempt', canPay: false, canRequestAdjudication: true });
            expect((await initiate(req({ agreementId: id, amount: 0, hash: q.hash }))).status).toBe(409);
            expect(gateway).not.toHaveBeenCalled();
          } else {
            expect(q).toMatchObject({ amount: 93600, months: 12, canPay: true, taxIdReady: false });
            const start = () => initiate(req({ agreementId: id, amount: q.amount, hash: q.hash }));
            actor.user = accounts[2];
            expect((await start()).status).toBe(403);
            actor.user = owner;
            if (q.mode === 'live') {
              const denied = await start();
              expect(denied.status).toBe(409);
              expect((await denied.json()).error).toContain('TIN');
            }
            await prisma.verifiedCredential.createMany({
              data: accounts.slice(0, 2).map(({ id: userId }) => ({
                userId, type: 'tin' as const, status: 'approved' as const, verifiedAt: new Date(),
              })),
            });
            const changed = await initiate(req({ agreementId: id, amount: 1, hash: q.hash }));
            expect(changed.status).toBe(409);
            const init = await start();
            expect(init.status, await init.clone().text()).toBe(200);
            expect((await init.json()).data).toMatchObject({
              status: 'assessment_pending', taxIdReady: true, rrr: null,
            });
            expect((await start()).status).toBe(200);
            const evidence = await prisma.stampDutyEvidence.findFirstOrThrow({
              where: { stampDuty: { agreementId: id } },
            });
            orderId = evidence.orderId;
            const assessmentReference = 'ASSESS-' + key;
            const record = () => recordAssessment(req({ agreementId: id, assessmentReference, rrr: reference }));
            actor.user = accounts[2];
            expect((await record()).status).toBe(403);
            actor.user = owner;
            if (uploaded) {
              const pending = await recordAssessment(req({ agreementId: id, assessmentReference }));
              expect(pending.status).toBe(200);
              expect((await pending.json()).data).toMatchObject({
                status: 'assessment_ready', assessmentReference, rrr: null, canVerify: false,
              });
            }
            const recorded = await record();
            expect(recorded.status, await recorded.clone().text()).toBe(200);
            expect((await recorded.json()).data).toMatchObject({
              status: 'payment_pending', assessmentReference, rrr: reference, mode: q.mode,
            });
            const rrr = reference;
            expect((await record()).status).toBe(200);
            expect((await recordAssessment(req({ agreementId: id, assessmentReference, rrr: '000000000001' }))).status).toBe(409);
            expect((await recordAssessment(req({ agreementId: id, assessmentReference: 'OTHER', rrr }))).status).toBe(409);
            expect((await (await start()).json()).data.rrr).toBe(rrr);
            expect(gateway).not.toHaveBeenCalled();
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
              amount = q.amount;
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
              amount = q.amount;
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
            if (uploaded || connect) {
              expect(issued.number).toMatch(/^SAMPLE-/);
              expect((await prisma.stampDuty.findUniqueOrThrow({ where: { agreementId: id } })).certificateUrl).toBeNull();
            }
            expect((await record()).status).toBe(409);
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
        await expect(prisma.agreementSigningFile.update({
          where: { agreementId: id },
          data: { current: Buffer.from('tampered') },
        })).rejects.toThrow(/Signing files on immutable agreements are immutable/);
        const intact = await download(req(), params);
        expect(intact.status).toBe(200);
        expect(Buffer.from(await intact.arrayBuffer()).equals(last!)).toBe(true);
        actor.user = accounts[3];
        expect((await download(req(), params)).status).toBe(403);
      },
      45000
    );
  }
);
