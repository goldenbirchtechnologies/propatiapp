import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api-auth';
import { money, plans } from '@/lib/plans';

const date = (value: Date) =>
  value.toLocaleDateString('en-NG', { dateStyle: 'long', timeZone: 'Africa/Lagos' });

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> },
) {
  const auth = await withAuth(request, ['tenant', 'agent', 'landlord', 'estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { reference } = await context.params;
  if (!/^PBILL-[a-f0-9]{36}$/.test(reference)) return new Response(null, { status: 404 });
  const b = await prisma.billingInvoice.findFirst({
    where: {
      reference,
      status: 'paid',
      ...(auth.user.role === 'admin' ? {} : { userId: auth.user.id }),
    },
  });
  if (!b?.paidAt) return new Response(null, { status: 404 });
  const email = b.email.replace(/[&<>"']/g, (char) => '&#' + char.charCodeAt(0) + ';');
  const period = b.cadence === 'once' ? 'One-time payment' : date(b.start) + ' – ' + date(b.end);
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
 <title>Receipt ${reference}</title><style>body{font:16px/1.6 system-ui;max-width:40rem;margin:8vh auto;padding:1rem;color:#142d29;overflow-wrap:anywhere}header,strong,p{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}strong{border-top:1px solid #abc;padding-top:1rem;font-size:1.3rem}small{color:#44645d}@media print{footer{display:none}}</style>
 <header><b>PropatiBox</b>Paid on ${date(b.paidAt)}</header>
 <h1>Payment receipt</h1><small>${reference}</small><p>Paid by ${email}</p>
 <h2>${plans[b.plan].name}</h2>${period}
 <p>Subscription <b>${money(b.amount)}</b></p><p>VAT <b>${money(b.vat)}</b></p>
 <strong>Total paid <span>${money(b.amount + b.vat)}</span></strong>
 <footer><br>Use your browser’s Print command to print or save this receipt as a PDF.</footer></html>`;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    },
  });
}
