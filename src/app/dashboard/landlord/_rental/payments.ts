import { prisma } from '@/lib/prisma';
import { parseKoboToNaira } from '@/lib/utils';

// The authenticated landlord is the payee. Keep provider payloads and banking details on the server.
export async function rentalPayments(landlordId: string) {
  try {
    const rows = await prisma.transaction.findMany({
      where: { payeeId: landlordId, type: { in: ['rent', 'caution', 'service_charge'] } },
      select: {
        id: true,
        reference: true,
        type: true,
        status: true,
        amount: true,
        createdAt: true,
        paidAt: true,
        listing: { select: { title: true } },
        payer: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      reference: row.reference || row.id,
      type: row.type,
      status: row.status,
      tenant: row.payer.fullName,
      property: row.listing?.title || 'Unassigned',
      amount: parseKoboToNaira(Number(row.amount)),
      date: (row.paidAt || row.createdAt).toLocaleDateString('sv-SE', { timeZone: 'Africa/Lagos' }),
    }));
  } catch (error) {
    console.error('Unable to load landlord payments', error);
    return null;
  }
}

export type Payments = Awaited<ReturnType<typeof rentalPayments>>;
export type Payment = NonNullable<Payments>[number];
