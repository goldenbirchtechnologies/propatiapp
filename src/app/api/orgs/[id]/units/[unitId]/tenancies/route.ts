import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { prisma } from '@/lib/prisma';
import { csvCell, tenancyStatus, tenancyStatusWhere, unitListingScope } from '@/lib/unit-detail';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  search: z.string().trim().max(120).default(''),
  status: z.enum(['all', 'active', 'pending', 'upcoming', 'ended']).default('all'),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  export: z.enum(['csv']).optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, { message: 'The end of the period must follow its start.' });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; unitId: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id, unitId } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'view');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  const query = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!query.success) return NextResponse.json({ error: 'Check the tenancy filters and date range.' }, { status: 400 });
  const unit = await prisma.unit.findFirst({ where: { id: unitId, organizationId: id }, select: { id: true, listingId: true } });
  if (!unit) return NextResponse.json({ error: 'Unit not found.' }, { status: 404 });
  const { page, search, status, from, to, export: exportFormat } = query.data;
  if (exportFormat && !access.canManage) return NextResponse.json({ error: 'Only an owner or manager can export tenant records.' }, { status: 403 });
  const now = new Date();
  const scope: Prisma.AgreementWhereInput = { listing: unitListingScope(unitId, unit.listingId), type: { not: 'sale' } };
  const where: Prisma.AgreementWhereInput = { AND: [scope, tenancyStatusWhere(status, now),
    ...(search ? [{ tenant: { OR: [
      { fullName: { contains: search, mode: 'insensitive' as const } },
      ...(access.canManage ? [{ email: { contains: search, mode: 'insensitive' as const } }, { phone: { contains: search, mode: 'insensitive' as const } }] : []),
    ] } }] : []),
    ...(from ? [{ OR: [{ endDate: null }, { endDate: { gte: new Date(`${from}T00:00:00Z`) } }] }] : []),
    ...(to ? [{ startDate: { lte: new Date(`${to}T23:59:59.999Z`) } }] : []),
  ] };
  try {
    const [total, allCount, openCount] = await Promise.all([
      prisma.agreement.count({ where }), prisma.agreement.count({ where: scope }),
      prisma.agreement.count({ where: { AND: [scope, { OR: [tenancyStatusWhere('pending', now), tenancyStatusWhere('active', now), tenancyStatusWhere('upcoming', now)] }] } }),
    ]);
    if (exportFormat && total > 10000) return NextResponse.json({ error: 'Narrow the tenancy period to export fewer than 10,000 records.' }, { status: 400 });
    const pageSize = 10;
    const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
    const records = await prisma.agreement.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: exportFormat ? 0 : (currentPage - 1) * pageSize, take: exportFormat ? Math.max(total, 1) : pageSize,
      select: {
        id: true, listingId: true, type: true, status: true, startDate: true, endDate: true, rentAmount: true, rentPeriod: true, cautionDeposit: true,
        pdfUrl: access.canManage, createdAt: true, landlordSignedAt: true, tenantSignedAt: true,
        tenant: { select: { id: true, fullName: true, avatarUrl: true, email: access.canManage, phone: access.canManage } },
        transactions: access.canManage ? { select: { id: true, amount: true, currency: true, type: true, status: true, paidAt: true, createdAt: true, description: true }, orderBy: { createdAt: 'desc' } } : false,
      },
    });
    // Only booking handovers tied to the same tenant, listing and tenancy
    // period qualify. Lease dates alone are not evidence of a physical move.
    const bookings = !exportFormat && records.length ? await prisma.booking.findMany({
      where: { OR: records.filter((record) => record.startDate && record.endDate).map((record) => ({
        listingId: record.listingId, guestId: record.tenant.id,
        checkIn: { gte: record.startDate!.toISOString().slice(0, 10), lte: record.endDate!.toISOString().slice(0, 10) },
        OR: [{ checkedInAt: { not: null } }, { checkedOutAt: { not: null } }],
      })) },
      select: { id: true, listingId: true, guestId: true, checkIn: true, checkedInAt: true, checkedOutAt: true },
      orderBy: { checkIn: 'desc' },
    }) : [];
    const data = records.map((record) => ({
      ...record, tenancyStatus: tenancyStatus(record, now),
      transactions: access.canManage ? record.transactions?.map((transaction) => ({ ...transaction, amount: transaction.amount.toString() })) : undefined,
      moveRecords: bookings.filter((booking) => booking.listingId === record.listingId && booking.guestId === record.tenant.id && record.startDate && record.endDate && booking.checkIn >= record.startDate.toISOString().slice(0, 10) && booking.checkIn <= record.endDate.toISOString().slice(0, 10)).map(({ id: bookingId, checkedInAt, checkedOutAt }) => ({ id: bookingId, checkedInAt, checkedOutAt })),
    }));
    if (exportFormat) {
      const rows = [['Tenant', 'Email', 'Phone', 'Rent (NGN)', 'Rent period', 'Security deposit (NGN)', 'Start date', 'End date', 'Tenancy status', 'Agreement status'],
        ...data.map((record) => [record.tenant.fullName, record.tenant.email, record.tenant.phone, record.rentAmount, record.rentPeriod, record.cautionDeposit, record.startDate?.toISOString().slice(0, 10), record.endDate?.toISOString().slice(0, 10), record.tenancyStatus, record.status])];
      return new NextResponse('\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="unit-tenant-history.csv"', 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({ success: true, data, pagination: { page: currentPage, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)), allCount }, hasOpenAgreement: openCount > 0, canManage: access.canManage });
  } catch (error) {
    console.error('Unit tenancy history error:', error);
    return NextResponse.json({ error: 'Could not load tenant history. Please try again.' }, { status: 500 });
  }
}
