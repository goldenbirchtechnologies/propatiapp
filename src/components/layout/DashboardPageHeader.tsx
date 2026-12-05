import { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';

interface DashboardPageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}

export function DashboardPageHeader({ eyebrow, title, description, actions, className }: DashboardPageHeaderProps) {
  return (
    <PageHeader
      title={title}
      description={description}
      actions={actions}
      breadcrumb={eyebrow ? [eyebrow] : undefined}
      className={className}
    />
  );
}
