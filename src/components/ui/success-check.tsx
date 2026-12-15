'use client';

import { CircleCheck, type LucideProps } from 'lucide-react';
import { useEntrance } from '@/hooks/useEntrance';
import { cn } from '@/lib/utils';

export function SuccessCheck({ className, ...props }: LucideProps) {
  const ref = useEntrance<SVGSVGElement>('success');
  return <CircleCheck ref={ref} aria-hidden="true" className={cn('origin-center', className)} {...props} />;
}
