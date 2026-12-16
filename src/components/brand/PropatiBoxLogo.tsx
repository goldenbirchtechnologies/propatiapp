'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import PropatiBoxMinimalistVectorLogo2K20261011112311Mark from './PropatiBoxMinimalistVectorLogo2K20261011112311Mark';

interface PropatiBoxLogoProps {
  variant?: 'horizontal' | 'iconOnly';
  size?: 'sm' | 'md' | 'lg';
  withTM?: boolean;
  className?: string;
  href?: string | null;
  iconClassName?: string;
  textClassName?: string;
}

const sizeMap = {
  sm: { icon: 30, textH: 18, gap: 8 },
  md: { icon: 36, textH: 22, gap: 10 },
  lg: { icon: 48, textH: 28, gap: 12 },
};

function Icon({ size }: { size: number }) {
  return <PropatiBoxMinimalistVectorLogo2K20261011112311Mark size={size} />;
}

function Wordmark({ height, withTM }: { height: number; withTM?: boolean }) {
  return (
    <svg
      height={height}
      viewBox={withTM ? '0 0 232 32' : '0 0 216 32'}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <text
        x="0"
        y="24.5"
        fontFamily="Inter, Poppins, ui-sans-serif, sans-serif"
        fontWeight="800"
        fontSize="29"
        letterSpacing="-1.4"
        fill="#08e109"
      >
        PropatiBox
      </text>
      {withTM && (
        <text
          x="217"
          y="10"
          fontFamily="Inter, ui-sans-serif, sans-serif"
          fontWeight="600"
          fontSize="9"
          fill="#08e109"
        >
          TM
        </text>
      )}
    </svg>
  );
}

export default function PropatiBoxLogo({
  variant = 'horizontal',
  size = 'md',
  withTM = false,
  className,
  href = '/',
  iconClassName,
  textClassName,
}: PropatiBoxLogoProps) {
  const dims = sizeMap[size];
  return (
    <LinkOrSpan href={href} ariaLabel="PropatiBox home">
      <span className={cn('inline-flex items-center', className)} style={{ gap: variant === 'horizontal' ? dims.gap : 0 }}>
        <span className={cn('inline-flex shrink-0', iconClassName)}>
          <Icon size={dims.icon} />
        </span>
        {variant === 'horizontal' && (
          <span className={cn('inline-flex items-center', textClassName)}>
            <Wordmark height={dims.textH} withTM={withTM} />
          </span>
        )}
      </span>
    </LinkOrSpan>
  );
}

function LinkOrSpan({ href, children, ariaLabel }: { href: string | null; children: React.ReactNode; ariaLabel: string }) {
  if (href === null) return <span aria-label={ariaLabel}>{children}</span>;
  return (
    <Link href={href} className="inline-flex items-center" aria-label={ariaLabel}>
      {children}
    </Link>
  );
}

export function PropatiBoxIcon({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0', className)}>
      <Icon size={size} />
    </span>
  );
}
