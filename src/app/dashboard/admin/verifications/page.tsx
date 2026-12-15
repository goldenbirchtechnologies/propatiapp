import { getTranslations } from 'next-intl/server';
import {OwnerReview} from './OwnerReview';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';

export default async function AdminVerificationsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'admin') redirect(getRoleRedirectPath(user.role));

  const displayName = user.fullName || 'Admin';

  const [totalVerifications, pendingCount, inProgressCount, certifiedCount, recentVerifications] = await Promise.all([
    prisma.verification.count(),
    prisma.verification.count({ where: { overallStatus: 'not_started' } }),
    prisma.verification.count({ where: { overallStatus: 'in_progress' } }),
    prisma.verification.count({ where: { overallStatus: 'certified' } }),
    prisma.verification.findMany({
      take: 10,
      orderBy: { updatedAt: 'desc' },
      include: {
        listing: { select: { title: true, address: true } },
        owner: { select: { fullName: true } },
      },
    }),
  ]);

  const [documents,subjects]=await Promise.all([
    prisma.landlordDocument.findMany({where:{status:{in:['submitted','under_review']}},orderBy:{createdAt:'asc'},take:50,select:{id:true,name:true,category:true,status:true,url:true,expiresAt:true,user:{select:{fullName:true}}}}),
    prisma.legalSubject.findMany({where:{status:'pending_verification',OR:['company','joint'].map(type=>({type,primaryUser:{landlordProfile:{legalEntityType:type}}}))},take:50,select:{id:true,name:true,type:true,registrationNumber:true,members:{select:{fullName:true,status:true,ownershipPercent:true}}}})
  ]);
  return (
    <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={displayName} userAvatar={user.avatarUrl || undefined}>

      <ErrorBoundary>

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight">{copyText('navigation.verifications')}</h1>
            <p className="text-zinc-600 dark:text-zinc-400 mt-1">Manage platform-wide user verifications.</p>
          </div>
          <button className="px-4 py-2 bg-green-600 text-on-success rounded-lg hover:bg-green-700">
            New Batch
          </button>
        </div>

        {(documents.length>0||subjects.length>0)&&<section className="divide-y rounded-xl border px-5">
          <h2 className="py-4 text-lg font-semibold">Landlord documents & ownership</h2>
          {documents.map(doc=><div key={doc.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div><p>{doc.user.fullName} · {doc.category.replaceAll('_',' ')} {doc.expiresAt?' · Expires '+doc.expiresAt.toISOString().slice(0,10):''}</p>
            <a className="break-all text-sm underline" href={doc.url} target="_blank" rel="noreferrer">{doc.name}</a></div>
            <OwnerReview id={doc.id} started={doc.status==='under_review'}/>
          </div>)}
          {subjects.map(subject=><div key={subject.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div><p>{subject.name} · {subject.type} {subject.registrationNumber}</p><p className="text-sm">{subject.members.map(m=>m.fullName+(m.ownershipPercent?' '+m.ownershipPercent+'%':'')+' ('+m.status.replaceAll('_',' ')+')').join(', ')}</p></div>
            <OwnerReview id={subject.id} ownership/>
          </div>)}
        </section>}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">{copyText('common.total')}</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{totalVerifications.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">{copyText('common.notStarted')}</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{pendingCount.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">{copyText('common.inProgress')}</p>
            <p className="text-2xl font-bold text-amber-600 mt-2">{inProgressCount.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">{copyText('common.certified')}</p>
            <p className="text-2xl font-bold text-primary mt-2">{certifiedCount.toLocaleString()}</p>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950  overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Recent Verifications</h2>
          </div>
          {recentVerifications.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-zinc-600 dark:text-zinc-400">No verifications yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-white/[0.08] text-left text-zinc-600 dark:text-zinc-400">
                    <th className="p-3 font-medium">{copyText('common.listing')}</th>
                    <th className="p-3 font-medium">{copyText('common.owner')}</th>
                    <th className="p-3 font-medium">{copyText('common.layer')}</th>
                    <th className="p-3 font-medium">{copyText('common.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentVerifications.map((ver) => (
                    <tr key={ver.id} className="border-b border-zinc-200 dark:border-white/[0.08] last:border-0 hover:bg-zinc-100 dark:hover:bg-white dark:bg-zinc-900/50">
                      <td className="p-3 text-zinc-900 dark:text-white">{ver.listing?.title ?? '—'}</td>
                      <td className="p-3 text-zinc-900 dark:text-white">{ver.owner?.fullName ?? '—'}</td>
                      <td className="p-3 text-zinc-900 dark:text-white">{ver.currentLayer}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white">
                          {ver.overallStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    
      </ErrorBoundary>
</DashboardShell>
  );
}