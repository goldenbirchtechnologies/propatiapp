import type { SpaceOperationalStatus } from '@prisma/client';

export const root = '/dashboard/landlord';
export const propertiesPath = root + '/properties';
export const newListing = root + '/listing/new';
export const propertyPath = (id: string) => propertiesPath + '/' + id;
export const unitPath = (propertyId: string, id: string) => propertyPath(propertyId) + '/units/' + id;
export const reference = (id: string) => id.slice(0, 12).toUpperCase();
export const label = (value: string) => value.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
export const count = (n: number, word: string, plural = word + 's') => `${n} ${n === 1 ? word : plural}`;
export const date = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Lagos',
      })
    : '—';
export const money = (n?: number | null) =>
  n == null ? '—' : '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 2 });
export const period = (value?: string | null) => (value && value !== 'total' ? ' / ' + value : '');
export const percent = (part: number, total: number) =>
  total ? Math.round((part / total) * 100) + '%' : '—';
export const verified = (status: string) =>
  ['verified', 'certified', 'approved'].includes(status.toLowerCase());
export const openStatuses = ['open', 'assigned', 'in_progress'] as const;

export type Photo = { id: string; url: string; isCover: boolean };
export type EventItem = { title: string; detail: string; at: string; href?: string };
export type Payment = {
  id: string;
  type: string;
  status: string;
  amount: number;
  at: string;
  description: string | null;
};
export type Asset = {
  id: string;
  name: string;
  category: string;
  city: string;
  state: string;
  address: string;
  verificationStatus: string;
  onboardingStatus: string;
  cover: string | null;
  updatedAt: string;
  units: number;
  occupied: number;
  available: number;
  unlisted: number;
  live: number;
};

export function unitCounts(
  spaces: { operationalStatus: SpaceOperationalStatus; listings: { status: string }[] }[],
  directLive = 0
) {
  let occupied = 0,
    available = 0,
    unlisted = 0,
    live = directLive;
  for (const space of spaces) {
    const active = space.listings.filter((l) => l.status === 'active').length;
    live += active;
    if (space.operationalStatus === 'occupied') occupied++;
    if (space.operationalStatus === 'available') {
      available++;
      if (!active) unlisted++;
    }
  }
  return { units: spaces.length, occupied, available, unlisted, live };
}

export function summary(assets: Asset[]) {
  return assets.reduce(
    (acc, p) => ({
      units: acc.units + p.units,
      occupied: acc.occupied + p.occupied,
      available: acc.available + p.available,
      unlisted: acc.unlisted + p.unlisted,
      live: acc.live + p.live,
    }),
    { units: 0, occupied: 0, available: 0, unlisted: 0, live: 0 }
  );
}

// Nigeria observes UTC+1 year-round. Use the payment month even on a UTC server.
const wat = 3600000;
export function revenueWindow(now: Date) {
  const local = new Date(now.getTime() + wat);
  const month = (delta: number) =>
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + delta, 1) - wat;
  return Array.from({ length: 6 }, (_, i) => ({
    start: new Date(month(i - 5)),
    end: new Date(month(i - 4)),
    label: new Date(month(i - 5)).toLocaleDateString('en-GB', {
      month: 'short',
      timeZone: 'Africa/Lagos',
    }),
  }));
}

export function monthlyReceipts(
  months: ReturnType<typeof revenueWindow>,
  payments: { amount: bigint; paidAt: Date | null; createdAt: Date }[]
) {
  return months.map(({ label, start, end }) => {
    const kobo = payments.reduce((sum, p) => {
      const at = p.paidAt ?? p.createdAt;
      return at >= start && at < end ? sum + p.amount : sum;
    }, BigInt(0));
    return { label, value: Number(kobo) / 100 };
  });
}
