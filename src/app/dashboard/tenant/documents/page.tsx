import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantDocumentsClient from './TenantDocumentsClient';

export default async function TenantDocumentsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'tenant') redirect('/dashboard');
  const documents = await prisma.document.findMany({ where: { uploadedById: user.id }, select: { id: true, type: true, version: true, name: true, url: true, mimeType: true, sizeBytes: true, createdAt: true, updatedAt: true }, orderBy: { createdAt: 'desc' } }).catch(() => []);
  const clientDocuments = documents.map((document) => ({
    id: document.id,
    type: document.type,
    version: document.version,
    name: document.name,
    downloadUrl: `/api/documents/${document.id}`,
    secureAccess: document.url.startsWith('private:cloudinary:'),
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes === null ? null : Number(document.sizeBytes),
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  }));
  return <TenantRailShell navigation={TENANT_NAVIGATION} userRole={user.role} userName={user.fullName} userAvatar={user.avatarUrl || undefined}><div className="mx-auto w-full max-w-6xl space-y-6"><div><h1 className="text-[1.65rem] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-white">{copyText('navigation.myDocuments')}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Manage your identity, employment and tenancy files.</p></div><TenantDocumentsClient initial={clientDocuments} /></div></TenantRailShell>;
}
