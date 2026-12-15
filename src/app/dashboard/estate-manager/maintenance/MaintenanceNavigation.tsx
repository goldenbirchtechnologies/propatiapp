'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Wrench,
  ClipboardList,
  ClipboardCheck,
  CalendarClock,
  HardHat,
  ReceiptText,
  ChartNoAxesColumn,
  Settings2,
} from 'lucide-react';
import './maintenance.css';

const maintenancePath = '/dashboard/estate-manager/maintenance';

const items = [
  ['Requests', '', Wrench],
  ['Work orders', '/work-orders', ClipboardList],
  ['Inspections', '/inspections', ClipboardCheck],
  ['Preventive', '/preventive', CalendarClock],
  ['Contractors', '/contractors', HardHat],
  ['Expenses', '/expenses', ReceiptText],
  ['Reports', '/reports', ChartNoAxesColumn],
  ['Settings', '/settings', Settings2],
] as const;

export default function MaintenanceNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const [, current, Icon] = items.find(([, path]) => pathname === maintenancePath + path) ?? items[0];

  return (
    <div className="mm-navigation">
      <nav className="mm-nav" aria-label="Maintenance sections">
        <label>
          <Icon size={17} aria-hidden />
          <select
            aria-label="Maintenance section"
            value={current}
            onChange={(event) => router.push(maintenancePath + event.target.value)}
          >
            {items.map(([label, path]) => (
              <option key={path} value={path}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {items.map(([label, path, ItemIcon]) => (
          <Link key={path} href={maintenancePath + path} aria-current={path === current ? 'page' : undefined}>
            <ItemIcon size={16} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
