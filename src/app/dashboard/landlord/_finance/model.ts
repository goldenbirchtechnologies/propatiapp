import { localDay } from '@/lib/tenant-payments';

export function periodDates(year: string, month = 'all') {
  if (month === 'all') return { from: year + '-01-01', to: year + '-12-31' };
  return {
    from: year + '-' + month + '-01',
    to: new Date(Date.UTC(Number(year), Number(month), 0)).toISOString().slice(0, 10),
  };
}

export function reportDates(period: string, now = new Date()) {
  const to = localDay(now.toISOString());
  const [year, month] = to.split('-');
  const startMonth =
    period === 'year'
      ? 1
      : period === 'quarter'
        ? Math.floor((Number(month) - 1) / 3) * 3 + 1
        : Number(month);
  return { from: year + '-' + String(startMonth).padStart(2, '0') + '-01', to };
}

export function projection(units: number, rent: number, occupancy: number, expenses: number) {
  const gross = (units * rent * occupancy) / 100;
  const net = gross - expenses;
  return {
    gross,
    net,
    annual: net * 12,
    breakEven: units * rent ? (expenses * 100) / (units * rent) : null,
  };
}

// Keep whole naira compact. When kobo are present, show both decimal places.
export function money(amount: number) {
  const kobo = Math.round(amount * 100);
  return (
    (kobo < 0 ? '−₦' : '₦') +
    (Math.abs(kobo) / 100).toLocaleString('en-NG', {
      minimumFractionDigits: kobo % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}
