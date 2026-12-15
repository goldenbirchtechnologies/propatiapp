'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { AlertCircle, type LucideIcon } from 'lucide-react';
import { s } from '../_portfolio/Workspace';
import o from './operations.module.css';

export { o };

type Metric = [label: string, value: ReactNode, icon: LucideIcon];

export function Overview({ items }: { items: Metric[] }) {
  return (
    <dl className={o.summary}>
      {items.map(([title, value, Icon], index) => (
        <div key={title}>
          {index === 0 && (
            <svg
              className={o.elevation}
              aria-hidden
              viewBox="0 0 126 104"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
            >
              <path d="M5 105V76l30-13 21 8M35 63v42M56 105V35l39-16 28 11v75M95 19v86M61 33V23l30-12 26 10v7M91 11v9M78 16V2" />
              {Array.from({ length: 9 }, (_, i) => (
                <path
                  key={i}
                  transform={'translate(0 ' + i * 9 + ')'}
                  d="M61 43l29-12m10 0 18 7M10 84l20-9m10 1 11 4"
                />
              ))}
              <path d="M71 38v67M81 34v71m25-72v72m6-69v69" />
            </svg>
          )}
          <dt>
            <Icon size={17} aria-hidden />
            {title}
          </dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LoadingRows() {
  return (
    <div className={o.loading} role="status">
      <span className="sr-only">Loading records…</span>
      <i />
      <i />
      <i />
    </div>
  );
}

export function Problem({ children, retry }: { children: ReactNode; retry?: () => void }) {
  const copyText = useTranslations();

  return (
    <div role="alert" className={o.error}>
      <AlertCircle size={17} />
      <span className={s.grow}>{children}</span>
      {retry && (
        <button className={s.btn} onClick={retry}>
          {copyText('common.tryAgain')}
        </button>
      )}
    </div>
  );
}
