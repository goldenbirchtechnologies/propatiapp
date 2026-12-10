import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, WalletCards } from 'lucide-react';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import PaystackDedicatedAccountCard from '@/components/payments/PaystackDedicatedAccountCard';
import { AccountPageHeader, AccountSection } from '@/components/tenant-account/AccountUI';
import TenantWalletClient from './TenantWalletClient';

export default async function TenantWalletPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');
  const wallet = await prisma.wallet.findUnique({ where: { userId: user.id }, include: { transactions: { orderBy: { createdAt: 'desc' }, take: 50 } } }).catch(() => null);
  const rows = wallet?.transactions.map((transaction) => ({ id: transaction.id, type: transaction.type, status: transaction.status, amount: Number(transaction.amount), fee: Number(transaction.fee || 0), currency: transaction.currency, reference: transaction.reference, channel: transaction.channel, description: transaction.description, createdAt: transaction.createdAt.toISOString() })) || [];

  return <TenantRailShell navigation={TENANT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><div className="mx-auto w-full max-w-6xl space-y-6"><AccountPageHeader eyebrow="Financial management" title="Wallet" description="Manage available funds and review wallet activity without confusing it with rent payments." actions={<Link href="/dashboard/tenant/payments" className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/[0.05]">Rent & payments <ArrowRight className="h-4 w-4" /></Link>} />{wallet && <PaystackDedicatedAccountCard />}{wallet ? <TenantWalletClient balance={Number(wallet.balance)} reservedBalance={Number(wallet.reservedBalance)} transactions={rows} /> : <AccountSection title="No wallet is active" description="Rent payments and payment history are not wallet funds."><div className="p-10 text-center"><WalletCards className="mx-auto h-8 w-8 text-zinc-400" /><h2 className="mt-3 font-semibold text-zinc-900 dark:text-white">Wallet operations are not available yet</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">No wallet record exists for this account. Your rent and invoice payments remain available in the Payments workspace.</p><Link href="/dashboard/tenant/payments" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">Open payments <ArrowRight className="h-4 w-4" /></Link></div></AccountSection>}</div></TenantRailShell>;
}
