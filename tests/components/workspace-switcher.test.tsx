import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import WorkspacesPage from '@/app/dashboard/workspaces/page';
import { OrganizationSwitcher } from '@/components/organizations/OrganizationSwitcher';
import en from '../../messages/en.json';

const mock = vi.hoisted(() => ({ current: vi.fn(), overview: vi.fn(), choices: vi.fn() }));
vi.mock('@/lib/auth', async original => ({
  ...await original<typeof import('@/lib/auth')>(), getCurrentUser: mock.current,
}));
vi.mock('@/lib/workspace-context', () => ({ workspaceChoices: mock.choices }));
vi.mock('@/lib/workspace-overview', () => ({ workspaceOverview: mock.overview }));
vi.mock('@/app/dashboard/workspaces/actions', () => ({ enterEstate: vi.fn() }));
vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: keyof typeof en.workspaces) => en.workspaces[key],
}));

const org = { id: 'org_a', name: 'Harbour', seat: 'accountant' };
const view = async (orgId?: string | string[]) => renderToStaticMarkup(
  await WorkspacesPage({ searchParams: Promise.resolve({ orgId }) }),
);

beforeEach(() => {
  vi.resetAllMocks();
  mock.current.mockResolvedValue({ id: 'alice', role: 'tenant', fullName: 'Alice' });
  mock.choices.mockResolvedValue([org, { id: 'org_b', name: 'Garden', seat: 'owner' }]);
  mock.overview.mockResolvedValue({
    ...org, metrics: { total: null, leases: null, ledger: 0, tickets: null }, properties: [], canOpenEstate: false,
  });
});

describe('workspace switching', () => {
  it.each(['en', 'yo', 'ha', 'ig'] as const)('labels the current organization in %s', locale => {
    const html = renderToStaticMarkup(<OrganizationSwitcher name="Harbour" />, locale);
    expect(html).toContain('href="/dashboard/workspaces"');
    expect(html).toContain('Harbour');
    expect(html).not.toContain('workspaces.switch');
  });

  it('shows only available records and keeps the account dashboard distinct', async () => {
    const html = await view(org.id);
    expect(html).toContain('href="/dashboard/tenant"');
    expect(html).toContain('href="/dashboard/workspaces?orgId=org_b"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain(en.workspaces.ledger);
    expect(html).not.toContain(en.workspaces.tickets);
    expect(html).not.toContain(en.workspaces.open);
  });

  it('does not select a different membership for an unknown, missing or repeated query', async () => {
    expect(await view()).toContain(en.workspaces.choose);
    expect(await view('unrelated')).toContain(en.workspaces.unavailable);
    expect(await view(['org_a', 'org_b'])).toContain(en.workspaces.unavailable);
    expect(mock.overview).not.toHaveBeenCalled();
  });

  it('supports a personal dashboard without any organizations', async () => {
    mock.choices.mockResolvedValue([]);
    const html = await view();
    expect(html).toContain(en.workspaces.empty);
    expect(html).toContain('href="/dashboard/tenant"');
  });

  it('offers an estate entry only to eligible members and links only published listings', async () => {
    mock.current.mockResolvedValue({ id: 'alice', role: 'estate_manager', fullName: 'Alice' });
    mock.overview.mockResolvedValue({
      ...org, seat: 'manager', canOpenEstate: true, metrics: { total: 2 },
      properties: [{ id: 'public', title: 'Flat', published: true }, { id: 'private', title: 'House', published: false }],
    });
    const html = await view(org.id);
    expect(html).toContain(en.workspaces.open);
    expect(html).toContain('href="/listings/public"');
    expect(html).not.toContain('/listings/private');
  });
});
