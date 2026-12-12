'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const items = [
  ['Requests', '/dashboard/estate-manager/maintenance'],
  ['Work orders', '/dashboard/estate-manager/maintenance/work-orders'],
  ['Inspections', '/dashboard/estate-manager/maintenance/inspections'],
  ['Preventive', '/dashboard/estate-manager/maintenance/preventive'],
  ['Contractors', '/dashboard/estate-manager/maintenance/contractors'],
  ['Expenses', '/dashboard/estate-manager/maintenance/expenses'],
  ['Reports', '/dashboard/estate-manager/maintenance/reports'],
  ['Settings', '/dashboard/estate-manager/maintenance/settings'],
];

export default function MaintenanceNavigation() {
  const pathname = usePathname();
  return <nav aria-label="Maintenance sections" className="-mx-1 flex overflow-x-auto border-b border-zinc-200 px-1 dark:border-zinc-800">{items.map(([label, href]) => {
    const active = href === '/dashboard/estate-manager/maintenance' ? pathname === href : pathname.startsWith(href);
    return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn('shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', active ? 'border-emerald-600 text-emerald-900 dark:border-emerald-400 dark:text-emerald-200' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>;
  })}</nav>;
}
