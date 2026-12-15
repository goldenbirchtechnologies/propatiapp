import { prisma } from '@/lib/prisma';

export default async function AdminInvoiceList() {
  const invoices = await prisma.invoice.findMany({
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      dueDate: true,
      amount: true,
      currency: true,
      tenant: { select: { fullName: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 100,
  });
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Recent invoices</h1>
      {!invoices.length ? (
        <p>No invoices yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <caption className="sr-only">Latest 100 invoices across all accounts</caption>
            <thead>
              <tr>
                {['Reference', 'Tenant', 'Due date', 'Status', 'Amount'].map((label) => (
                  <th key={label} className="p-3" scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id} className="border-t">
                  <th className="p-3 font-medium" scope="row">
                    {i.invoiceNumber}
                  </th>
                  <td className="p-3">{i.tenant?.fullName ?? 'Unassigned'}</td>
                  <td className="p-3">{i.dueDate.toLocaleDateString('en-NG')}</td>
                  <td className="p-3">{i.status}</td>
                  <td className="p-3">
                    {i.currency} {i.amount.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
