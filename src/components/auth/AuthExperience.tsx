'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Check, Moon, Sun } from 'lucide-react';
import { BuildingsIcon } from '@phosphor-icons/react/dist/csr/Buildings';
import { HandshakeIcon } from '@phosphor-icons/react/dist/csr/Handshake';
import { HouseLineIcon } from '@phosphor-icons/react/dist/csr/HouseLine';
import { KeyIcon } from '@phosphor-icons/react/dist/csr/Key';
import { SealCheckIcon } from '@phosphor-icons/react/dist/csr/SealCheck';
import { useTheme } from '@/components/providers/ThemeProvider';
import styles from './AuthExperience.module.css';

export const AUTH_ROLES = [
  {
    id: 'landlord',
    title: 'Landlord / Property owner',
    description: 'List properties and track rent.',
    icon: HouseLineIcon,
  },
  {
    id: 'tenant',
    title: 'Tenant',
    description: 'Find a home and manage your tenancy.',
    icon: KeyIcon,
  },
  {
    id: 'agent',
    title: 'Agent',
    description: 'Manage listings and client enquiries.',
    icon: HandshakeIcon,
  },
  {
    id: 'estate_manager',
    title: 'Estate manager',
    description: 'Oversee residents and maintenance.',
    icon: BuildingsIcon,
  },
] as const;

export type AuthRole = (typeof AUTH_ROLES)[number]['id'];

export function getAuthClerkAppearance(isDark: boolean) {
  const text = isDark ? '#f1f7f3' : '#102d24';
  const surface = isDark ? '#101b17' : '#ffffff';
  return {
    elements: {
      rootBox: styles.clerk,
      cardBox: styles.card,
      card: styles.card,
      footer: 'hidden',
      socialButtonsBlockButton: styles.social,
      formButtonPrimary: styles.primary,
      formFieldInput: styles.input,
      formFieldLabel: styles.label,
      formFieldAction: styles.link,
      identityPreviewEditButton: styles.link,
    },
    variables: {
      colorPrimary: '#08784f',
      colorTextOnPrimaryBackground: '#ffffff',
      colorText: text,
      colorTextSecondary: isDark ? '#adbbb5' : '#5e7069',
      colorBackground: surface,
      colorInputBackground: isDark ? '#182720' : surface,
      colorInputText: text,
      colorDanger: isDark ? '#ffadad' : '#a12626',
      borderRadius: '0.625rem',
      fontFamily: 'var(--font-inter), sans-serif',
    },
  };
}

export function AuthLoading() {
  return (
    <div role="status" className={styles.loading}>
      <span className="sr-only">Loading account form…</span>
    </div>
  );
}

function AuthShowcase() {
  return (
    <aside className={styles.showcase}>
      <div className={styles.scene} />
      <p className={styles.marketplace}>
        <SealCheckIcon weight="fill" size={22} aria-hidden />
        Nigeria&apos;s verified property marketplace
      </p>
      <h2>Your property,<br /><em>in one place.</em></h2>
    </aside>
  );
}

export function AuthFrame({
  children,
  signUp = false,
  signInHref = '/sign-in',
  signUpHref = '/sign-up',
}: {
  children: ReactNode;
  signUp?: boolean;
  signInHref?: string;
  signUpHref?: string;
}) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className={styles.frame}>
      <div className={styles.workspace}>
        <header className={styles.header}>
          <Link href="/" aria-label="PropatiBox home">
            <Image src="/brand/propatibox-logo.svg" alt="PropatiBox" width={166} height={35} priority />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            className={styles.theme}
          >
            {resolvedTheme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </button>
        </header>

        <div id="auth-content" className={styles.content}>
          {children}
          <p className={styles.switchAccount}>
            {signUp ? 'Already have an account?' : "Don’t have an account?"}{' '}
            <Link href={signUp ? signInHref : signUpHref} className={styles.link}>
              {signUp ? 'Sign in' : 'Sign up'}
            </Link>
          </p>
        </div>

        <footer className={styles.footer}>
          <span>© 2026 PropatiBox</span>
          <nav aria-label="Legal">
            <Link href="/terms-of-agreement">Terms</Link>
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/cookies">Cookies</Link>
          </nav>
        </footer>
      </div>
      <AuthShowcase />
    </div>
  );
}

export function AuthProgress({ step, onStepOne }: { step: 1 | 2; onStepOne: () => void }) {
  return (
    <nav aria-label="Registration progress" className={styles.progress}>
      <button
        type="button"
        onClick={onStepOne}
        disabled={step === 1}
        aria-current={step === 1 ? 'step' : undefined}
      >
        <span>{step === 1 ? '1' : <Check size={14} aria-hidden />}</span>
        Account type
      </button>
      <span aria-current={step === 2 ? 'step' : undefined}>
        <span>2</span>
        Your details
      </span>
    </nav>
  );
}

export function RoleCard({
  role,
  selected,
  tabIndex,
  onSelect,
  onKeyDown,
}: {
  role: (typeof AUTH_ROLES)[number];
  selected: boolean;
  tabIndex: number;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const Icon = role.icon;
  return (
    <button
      type="button"
      id={`account-type-${role.id}`}
      role="radio"
      aria-checked={selected}
      tabIndex={tabIndex}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={styles.role}
    >
      <span className={styles.icon}><Icon size={23} weight="duotone" aria-hidden /></span>
      <span><strong>{role.title}</strong>{role.description}</span>
      <span className={styles.radio}>{selected && <Check size={13} strokeWidth={3} aria-hidden />}</span>
    </button>
  );
}

export function ContinueButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={styles.primary}>
      Continue <ArrowRight size={17} aria-hidden />
    </button>
  );
}
