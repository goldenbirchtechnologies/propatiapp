'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Check, ChevronRight, LockKeyhole } from 'lucide-react';
import { Cover, s } from './Workspace';
import { propertiesPath, root } from './model';
import styles from './editor.module.css';

export { styles as e };

export function Editor({
  title,
  step,
  steps,
  goTo,
  children,
  actions,
  footer,
  category,
  photo,
  name,
  detail,
  blocked,
  sidebar,
  price,
  back = propertiesPath,
}: {
  title: string;
  step: number;
  steps: string[];
  goTo: (index: number) => void;
  children: ReactNode;
  actions?: ReactNode;
  footer: ReactNode;
  category: string;
  photo?: string;
  name: string;
  detail: string;
  blocked?: boolean;
  price?: string;
  sidebar?: ReactNode;
  back?: string;
}) {
  const copyText = useTranslations();

  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }, [step]);
  return (
    <div className={s.workspace}>
      <header className={s.pageHead}>
        <div>
          <nav className={s.breadcrumb} aria-label={copyText('workspace.breadcrumb')}>
            <Link href={back}>{copyText('navigation.myProperties')}</Link>
            <ChevronRight size={14} />
            {title}
          </nav>
          <h1 className={styles.title} ref={heading} tabIndex={-1}>
            {title}
          </h1>
        </div>
        {actions && <div className={s.actions}>{actions}</div>}
      </header>
      <nav aria-label={title + ' progress'} className={styles.steps}>
        {steps.map((item, i) => (
          <button
            key={item}
            type="button"
            aria-current={step === i ? 'step' : undefined}
            aria-label={'Step ' + (i + 1) + ' · ' + item}
            disabled={i > step}
            onClick={() => goTo(i)}
          >
            <span>{i < step ? <Check size={15} /> : i + 1}</span>
            <b>{item}</b>
          </button>
        ))}
      </nav>
      <div className={styles.layout}>
        {(sidebar || step !== steps.length - 1) && (
          <aside className={styles.rail}>
            {step !== steps.length - 1 && (
              <div className={styles.summary}>
                <div className={styles.art}>
                  <Cover category={category} name={name} src={photo} />
                </div>
                <div>
                  <strong>{name}</strong>
                  <small>{detail}</small>
                  {price && <p className={styles.price}>{price}</p>}
                </div>
              </div>
            )}
            {sidebar}
          </aside>
        )}
        <div className={styles.sheet} key={step}>
          {blocked && (
            <div className={styles.note}>
              <LockKeyhole size={16} />
              <span>
                You can save a draft. <Link href={root + '?onboarding=1'}>Complete onboarding</Link>{' '}
                to publish on the marketplace.
              </span>
            </div>
          )}
          <div className={styles.caption}>
            {copyText('common.step')} {step + 1} of {steps.length} <span>·</span> {steps[step]}
          </div>
          {children}
          <footer className={styles.footer}>{footer}</footer>
        </div>
      </div>
    </div>
  );
}
