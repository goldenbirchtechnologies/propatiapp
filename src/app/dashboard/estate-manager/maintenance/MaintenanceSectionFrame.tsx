import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import MaintenanceNavigation from './MaintenanceNavigation';

export default function MaintenanceSectionFrame({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <main className="mx-auto w-full max-w-[1500px] space-y-5 px-4 py-5 sm:px-6 lg:px-8"><PageHeader  title={title} description={description} /><MaintenanceNavigation />{children}</main>;
}
