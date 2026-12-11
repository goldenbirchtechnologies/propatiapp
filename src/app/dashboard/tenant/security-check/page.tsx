import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import TenantSecurityChallengeClient from './TenantSecurityChallengeClient';

export default async function TenantSecurityChallengePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'tenant') redirect('/sign-in');
  const { next } = await searchParams;

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-8 text-zinc-900 dark:bg-black dark:text-white sm:px-6">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-8 flex items-center justify-between">
          <PropatiBoxLogo href="/" size="sm" />
          <Link href="/api/auth/sign-out" className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">Sign out</Link>
        </div>
        <TenantSecurityChallengeClient nextPath={next ?? '/dashboard/tenant'} />
      </div>
    </main>
  );
}
