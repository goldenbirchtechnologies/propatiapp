'use client';

import type { ReactNode } from 'react';
import { useEntrance } from '@/hooks/useEntrance';
import styles from './ListingArticle.module.css';

export function ListingArticle({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useEntrance<HTMLElement>('listing');
  return (
    <article ref={ref} className={`${styles.article} ${className}`}>
      {children}
    </article>
  );
}
