import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deliverPartnerEmails, partnerEmail } from '@/lib/partner-email';

const queue = vi.hoisted(() => ({
  findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), update: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { partnerEmail: queue } }));

const event = {
  id: 'notice', attempts: 0, sentAt: null, reference: 'PB-0123456789ABCDEF',
  confirmation: true, status: 'received' as const,
  request: { email: 'partner@example.com', language: 'en', message: 'private-text' },
};
const send = vi.fn();

describe('partner notifications', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('RESEND_API_KEY', 're_stub');
    vi.stubEnv('EMAIL_FROM', 'PropatiBox <team@example.com>');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://portal.example.com');
    vi.stubGlobal('fetch', send);
    queue.findUnique.mockResolvedValue(event);
    queue.findMany.mockResolvedValue([]);
    queue.updateMany.mockResolvedValue({ count: 1 });
    send.mockResolvedValue({ ok: true, json: async () => ({ id: 'accepted' }) });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(['en', 'ha', 'ig', 'yo'])('renders localized safe emails in %s', async language => {
    const request = { ...event.request, language };
    const confirmation = await partnerEmail({ ...event, request });
    const update = await partnerEmail({ ...event, request, confirmation: false, status: 'reviewing' });
    expect(confirmation.subject).not.toEqual(update.subject);
    for (const mail of [confirmation, update]) {
      expect(mail.subject).toContain(event.reference);
      expect(mail.html).toContain('lang="' + language + '"');
      expect(mail.text).toContain('https://portal.example.com/partners/track');
      expect(mail.html + mail.text).not.toMatch(/private-text|partner@example|partners\.|common\./);
    }
  });

  it('only marks a notice sent after provider acceptance', async () => {
    await deliverPartnerEmails(event.id);
    expect(send).toHaveBeenCalledOnce();
    const [url, options] = send.mock.calls[0];
    expect(url).toEqual('https://api.resend.com/emails');
    expect(options.headers['Idempotency-Key']).toBe('partner/notice');
    expect(JSON.parse(options.body)).toMatchObject({ to: event.request.email, from: process.env.EMAIL_FROM });
    expect(queue.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: event.id }, data: { sentAt: expect.any(Date) },
    });
  });

  it('leaves the queue pending when credentials are missing', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    await deliverPartnerEmails(event.id);
    expect(queue.updateMany).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('does not send twice when workers race or the event has been processed', async () => {
    queue.updateMany.mockResolvedValueOnce({ count: 0 });
    await deliverPartnerEmails(event.id);
    queue.findUnique.mockResolvedValueOnce({ ...event, sentAt: new Date() });
    await deliverPartnerEmails(event.id);
    expect(send).not.toHaveBeenCalled();
    expect(queue.update).not.toHaveBeenCalled();
  });

  it('uses the original idempotency key when a later worker retries a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    send.mockResolvedValueOnce({ ok: false, status: 429 });
    await deliverPartnerEmails(event.id);
    expect(queue.update).not.toHaveBeenCalled();
    expect(queue.updateMany.mock.calls[0][0].data.dueAt.getTime()).toBeGreaterThan(Date.now());
    queue.findMany.mockResolvedValueOnce([{ id: event.id }]);
    queue.findUnique.mockResolvedValueOnce({ ...event, attempts: 1 });
    await deliverPartnerEmails();
    expect(send.mock.calls.map(call => call[1].headers['Idempotency-Key'])).toEqual(['partner/notice', 'partner/notice']);
    expect(queue.update).toHaveBeenCalledOnce();
  });
});
