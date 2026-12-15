import { localFaqs, searchGuides } from '@/i18n/guides';
import { departmentLabel, supportPriority, supportStatuses, supportFailure } from '@/i18n/support';
import { SUPPORT_DEPARTMENTS, getSupportArticlesForRole } from '@/lib/support';
import { readPreferences } from '@/i18n/preference';
import { readFileSync } from 'node:fs';
import { notificationService } from '@/lib/notification-service';
import { formatEvent } from '@/i18n/events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import { signupLanguage, languages, resolveLanguage, isLanguage, regionalTag, type Language } from '@/i18n/config';
import { loadCatalog } from '@/i18n/catalog';
import { useNotificationText } from '@/i18n/notifications';
import { communication, invitationEmail, organisationInvitation, resetEmail, verificationEmail } from '@/i18n/communication';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import { getWorkspaceCommands } from '@/lib/workspace-navigation';
import { getNavigationForRole, type NavItem } from '@/lib/navigation';
import { useStaticLabel } from '@/i18n/labels';
import { localDate, money } from '@/lib/tenant-payments';
import { saveLanguage } from '@/i18n/actions';
import { prisma } from '@/lib/prisma';

const session = vi.hoisted(() => ({clerkId: null as string | null, set: vi.fn(), get: vi.fn()}));
vi.mock('next/headers', () => ({cookies: async () => ({set: session.set, get: session.get})}));
vi.mock('@/lib/auth', () => ({getCurrentUserId: async () => session.clerkId}));

const locales = Object.keys(languages) as Language[];
const updateMany = vi.fn();

beforeEach(() => {
  session.clerkId = null;
  session.get.mockReset();
  session.set.mockClear();
  updateMany.mockReset();
  Object.assign(prisma.user, {updateMany});
});

it('ignores invalid saved preferences and prioritizes the profile over the visitor', () => {
  expect(signupLanguage({preferredLanguage: 'yo', role: 'admin'})).toBe('yo');
  expect(signupLanguage({preferredLanguage: 'admin'})).toBe('en');
  expect(resolveLanguage()).toBe('en');
  expect(resolveLanguage('fr', 'ig')).toBe('ig');
  expect(resolveLanguage('yo', 'ha')).toBe('yo');
  expect(resolveLanguage('en', 'yo')).toBe('en');
  for (const value of ['fr', 'ha-NG', 'constructor', '__proto__', null, ['yo']]) expect(isLanguage(value)).toBe(false);
});

it('restores the profile on sign-in and the visitor language after sign-out', async () => {
  session.get.mockReturnValue({value: 'ig'});
  expect(await readPreferences()).toEqual({locale: 'ig', timeZone: 'Africa/Lagos'});
  session.clerkId = 'returning-user';
  const profile = vi.spyOn(prisma.user, 'findUnique')
    .mockResolvedValueOnce({preferredLanguage: 'ha', timeZone: 'Europe/London'} as never)
    .mockResolvedValueOnce({preferredLanguage: 'yo', timeZone: 'Europe/London'} as never);
  try {
    expect(await readPreferences()).toEqual({locale: 'ha', timeZone: 'Europe/London'});
    expect(await readPreferences()).toEqual({locale: 'yo', timeZone: 'Europe/London'});
    session.clerkId = null;
    expect((await readPreferences()).locale).toBe('ig');
    expect(profile).toHaveBeenCalledTimes(2);
  } finally {
    profile.mockRestore();
  }
});

it('writes only an HTTP-only visitor cookie when signed out', async () => {
  for (const language of ['yo','ha','ig','en']) {
    expect(await saveLanguage(language)).toBe(true);
    expect(session.set).toHaveBeenLastCalledWith('propati_language', language, expect.objectContaining({path:'/', httpOnly:true, sameSite:'lax'}));
  }
  expect(updateMany).not.toHaveBeenCalled();
});

it('only updates the signed-in active user and does not commit a failed change to the cookie', async () => {
  session.clerkId = 'test';
  updateMany.mockResolvedValueOnce({count: 0}).mockResolvedValueOnce({count: 1});
  expect(await saveLanguage('de')).toBe(false);
  expect(await saveLanguage('ha')).toBe(false);
  expect(session.set).not.toHaveBeenCalled();
  expect(await saveLanguage('ig')).toBe(true);
  expect(updateMany).toHaveBeenCalledTimes(2);
  expect(updateMany).toHaveBeenLastCalledWith({where:{clerkId:'test',isActive:true,isBanned:false}, data:{preferredLanguage:'ig'}});
});

function RoleLinks({role}: {role: string}) {
  const label = useStaticLabel();
  return <>{getNavigationForRole(role).flatMap(entry => 'items' in entry ? entry.items : [entry]).map(item =>
    <a key={item.href} href={item.href}>{label(item.label)}</a>)}</>;
}

function NavigationGaps() {
  const translate = useStaticLabel();
  const labels = new Set<string>();
  function visit(item: NavItem) {
    labels.add(item.label);
    if (item.mobileLabel) labels.add(item.mobileLabel);
    item.children?.forEach(visit);
  }
  for (const role of ['tenant','agent','landlord','estate_manager','admin']) {
    for (const item of getNavigationForRole(role)) {
      if ('items' in item) {
        labels.add(item.title);
        item.items.forEach(visit);
      } else visit(item);
    }
    for (const command of getWorkspaceCommands(role)) {
      labels.add(command.group);
      labels.add(command.label);
    }
  }
  const missing = [...labels].filter(label => !translate(label) || translate(label) === label);
  return <>{missing.join(' | ')}</>;
}

function Notice({tagged}: {tagged: boolean}) {
  const display = useNotificationText()({title:'Name', body:'Property', createdAt: new Date(),
    data: tagged ? {messageKey:'paymentConfirmed',reference:'REF-00007'} : {}});
  return <p>{display.title} {display.body}</p>;
}

it('sends each recipient their own language through enabled channels', async () => {
  const targets = locales.map(locale => ({id:locale, preferredLanguage:locale, email:locale+'@example.org'}));
  const users = vi.spyOn(prisma.user,'findMany').mockResolvedValue(targets as never);
  const enabled = vi.spyOn(notificationService,'shouldNotifyUser').mockResolvedValue(true);
  const send = vi.spyOn(notificationService,'notify').mockResolvedValue();
  try {
    await notificationService.notifyUsersForEvent({
      userIds: locales, type: 'payment', channels: ['email','inapp'],
      event: {name:'invoicePaid', reference:'REF-0007', property:'Home <A>'},
    });
    expect(send).toHaveBeenCalledTimes(4);
    for (const locale of locales) {
      const request = send.mock.calls.find(([request])=>request.userId === locale)?.[0];
      expect(request?.title).toBe((await loadCatalog(locale)).events.invoicePaid);
      expect(request?.message).toContain('REF-0007');
      expect(request?.message).toContain('Home <A>');
      expect(request?.email?.html).toContain('Home &lt;A&gt;');
    }
  } finally {
    users.mockRestore();
    enabled.mockRestore();
    send.mockRestore();
  }
});

describe.each(locales)('%s', locale => {
  it('ships the entire reference catalog without relying on runtime fallback', () => {
    const read = (code: Language) => JSON.parse(readFileSync('messages/' + code + '.json','utf8')) as Record<string,Record<string,string>>;
    const reference = read('en');
    const candidate = read(locale);
    expect(Object.keys(candidate).sort()).toEqual(Object.keys(reference).sort());
    for (const area of Object.keys(reference)) {
      expect(Object.keys(candidate[area]).sort()).toEqual(Object.keys(reference[area]).sort());
      expect(Object.values(candidate[area]).every(value => typeof value === 'string' && !!value.trim())).toBe(true);
    }
  });

  it('shows a native accessible selector and all four options', async () => {
    const catalog = await loadCatalog(locale);
    const html = renderToStaticMarkup(<LocaleSwitcher />, locale);
    expect(html).toContain(catalog.language.choose);
    expect(html).toMatch(new RegExp('selected="">'+languages[locale]));
    for (const name of Object.values(languages)) expect(html).toContain(name);
  });

  it.each(['tenant','agent','estate_manager','admin','landlord'])('keeps %s routes and translates dashboard links', async role => {
    const catalog = await loadCatalog(locale);
    const html = renderToStaticMarkup(<RoleLinks role={role} />,locale);
    expect(html).toContain('/dashboard/'+role.replace('_','-'));
    expect(html).toContain(catalog.navigation.dashboard);
  });

  if (locale !== 'en') it('covers workspace tabs, groups, nested links, mobile and support labels', () => {
    expect(renderToStaticMarkup(<NavigationGaps />, locale)).toBe('');
  });

  it('renders tagged system events without translating untagged user content', async () => {
    const html = renderToStaticMarkup(<Notice tagged />,locale);
    expect(html).toContain((await loadCatalog(locale)).notifications.confirmed);
    expect(html).toContain('REF-00007');
    expect(renderToStaticMarkup(<Notice tagged={false} />,locale)).toContain('Name Property');
  });

  it('leaves invoice currency and names intact when switching languages', async () => {
    const t = await communication(locale);
    const event = formatEvent(t, locale, {name:'invoiceSent', amount:123.45, currency:'GBP', kind:'rent', property:'Property'});
    expect(event.message).toContain('Property');
    expect(event.message).toContain('GBP ' + new Intl.NumberFormat(regionalTag(locale)).format(123.45));
    expect(event.message).not.toContain('₦');
  });

  it('keeps references, amounts, names and links intact', async () => {
    const t = await communication(locale);
    const sms = t('notifications.securityOtp',{code:'004002'});
    expect(sms).toContain('004002');
    expect(sms.length).toBeLessThanOrEqual(134);
    const invite = await invitationEmail(locale, 'Ada & Co', 'https://example.org/?token=a&test=b', 'Property', '<b>My message</b>');
    expect(invite.html).toContain('Ada &amp; Co');
    expect(invite.html).toContain('&lt;b&gt;My message&lt;/b&gt;');
    expect(invite.text).toContain('token=a&test=b');
    const reset = await resetEmail(locale, 'Ada & Co', 'https://example.org/reset?token=abc123');
    expect(reset.html).toContain('Ada &amp; Co');
    expect(reset.html).toContain('token=abc123');
    const message = await verificationEmail({fullName:'John',preferredLanguage:locale}, 'House <A>', 'docsRejected','Review <text>');
    expect(message.html).toContain('House &lt;A&gt;');
    expect(message.text).toContain('Review <text>');
    const region = regionalTag(locale);
    expect(money(150029,'NGN',region)).toBe(new Intl.NumberFormat(region, {style:'currency', currency:'NGN'}).format(1500.29));
    expect(money(150029,'USD',region)).not.toEqual(money(150029,'NGN',region));
    expect(localDate('2026-12-31T23:30:00Z',region)).toContain('2027');
  });
});

describe.each(locales)('Localized support and invitations in %s', locale => {
  it('keeps the permitted guide set and searches translated titles and content', async () => {
    const t = await communication(locale);
    const guides = searchGuides(t, 'tenant');
    expect(guides.map(guide => guide.slug)).toEqual(getSupportArticlesForRole('tenant').map(a => a.slug));
    expect(guides.some(a => a.slug === 'publish-a-property-listing')).toBe(false);
    for (const guide of guides) {
      for (const query of [guide.title, ...guide.content]) {
        expect(searchGuides(t, 'tenant', query, guide.department).some(a => a.slug === guide.slug)).toBe(true);
      }
    }
    expect(searchGuides(t, 'admin')).toHaveLength(12);
    expect(searchGuides(t, 'tenant', 'Update your PropatiBox profile')).toHaveLength(1);
    expect(localFaqs(t)).toHaveLength(6);
    for (const department of SUPPORT_DEPARTMENTS) {
      expect(departmentLabel(t, department.key)).toBe(t(`helpTopics.${department.key}`));
    }
    expect(supportFailure(t, 'FORBIDDEN', 'fallback')).toBe(t('formErrors.forbidden'));
    expect(supportFailure(t, 'Support request not found', 'fallback')).toBe(t('formErrors.missing'));
    expect(supportFailure(t, { subject: ['test'] }, 'fallback')).toBe('fallback');
    expect(supportPriority(t, 'high')).toBe(t('events.high'));
    expect(supportStatuses(t).awaiting_user).toBe(t('support.awaitingYourReply'));
    expect(supportStatuses(t, true).awaiting_user).toBe(t('support.awaitingUser'));
    expect(t('support.messageCount', {count: 2})).toContain('2');
  });

  it('renders invitations without altering links, names, property titles or personal notes', async () => {
    const url = 'https://example.test/accept?token=Ab12&next=home';
    const input = {url, name: 'Chi & Co', message: 'Hi <Jo>!', property: 'House <2>', organisation: 'F & Co'};
    for (const kind of ['ownership', 'ownerReminder', 'join', 'rejoin', 'manager', 'managerReminder'] as const) {
      const {subject, html, text} = await organisationInvitation(locale, {
        name: input.name, url, message: input.message,
        ...(kind === 'ownership' || kind === 'ownerReminder' ? {kind, property: input.property} : {kind, organisation: input.organisation}),
      });
      expect(html).toContain('lang="' + locale + '"');
      expect(html).toContain('Chi &amp; Co');
      expect(html).toContain('Hi &lt;Jo&gt;!');
      expect(html).toContain('token=Ab12&amp;next=home');
      expect(text).toContain(url);
      expect(text).toContain(input.message);
      expect(text).toContain(kind === 'ownership' || kind === 'ownerReminder' ? input.property : input.organisation);
      expect(subject).not.toContain('invitations.');
    }
  });
});
