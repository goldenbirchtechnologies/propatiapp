'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Compass,
  Handshake,
  House,
  Moon,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { useTheme } from '@/components/providers/ThemeProvider';

export const AUTH_ROLES = [
  {
    id: 'landlord',
    title: 'Landlord / Property Owner',
    description: 'Own properties, publish listings, manage tenants, track rent and oversee your properties.',
    icon: Building2,
  },
  {
    id: 'tenant',
    title: 'Tenant',
    description: 'Find properties, manage your tenancy, access rental documents and handle tenancy-related activities.',
    icon: Search,
  },
  {
    id: 'agent',
    title: 'Agent',
    description: 'Represent property owners and clients, publish listings, manage leads and enquiries, and handle property transactions.',
    icon: Handshake,
  },
  {
    id: 'estate_manager',
    title: 'Estate Manager',
    description: 'Oversee property portfolios, coordinate owners, tenants, maintenance and rental operations.',
    icon: House,
  },
] as const;

export type AuthRole = (typeof AUTH_ROLES)[number]['id'];

export function getAuthClerkAppearance(isDark: boolean) {
  const text = isDark ? '#ededed' : '#183127';
  const muted = isDark ? '#a1a1aa' : '#607168';
  const surface = isDark ? '#121215' : '#ffffff';
  const input = isDark ? '#18181b' : '#ffffff';
  const linkTextClasses = isDark ? 'text-[#4edea3]' : 'text-[#08784f]';
  const mutedTextClasses = isDark ? 'text-[#a1a1aa]' : 'text-[#607168]';
  const inputFocusClasses = isDark
    ? 'focus:border-[#4edea3] focus:ring-[#4edea3]/20'
    : 'focus:border-[#08784f] focus:ring-[#08784f]/20';
  const focusRingClasses = isDark ? 'focus-visible:ring-[#4edea3]' : 'focus-visible:ring-[#08784f]';

  return {
    elements: {
      rootBox: 'w-full',
      card: 'w-full max-w-none bg-transparent shadow-none border-none p-0',
      cardBox: 'w-full max-w-none rounded-xl border-none bg-transparent p-0 shadow-none',
      headerTitle: 'hidden',
      headerSubtitle: 'hidden',
      socialButtonsBlockButton: `h-12 w-full rounded-lg border text-sm font-semibold shadow-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${isDark ? 'border-[#3f3f46] bg-[#18181b] text-[#ededed] hover:bg-[#27272a] focus-visible:ring-[#4edea3]' : 'border-[#d7e2dc] bg-white text-[#183127] hover:bg-[#f5f8f6] focus-visible:ring-[#08784f]'}`,
      socialButtonsBlockButtonText: 'font-semibold text-sm',
      dividerLine: isDark ? 'bg-[#3f3f46]' : 'bg-[#d7e2dc]',
      dividerText: `px-3 text-[11px] font-semibold uppercase tracking-[0.12em] ${isDark ? 'bg-[#121215] text-[#a1a1aa]' : 'bg-white text-[#607168]'}`,
      formFieldInput: `h-12 w-full rounded-lg border px-4 text-base focus:outline-none focus:ring-2 ${isDark ? 'border-[#3f3f46] bg-[#18181b] text-[#ededed] placeholder:text-[#71717a]' : 'border-[#cbd9d1] bg-white text-[#183127] placeholder:text-[#74857b]'} ${inputFocusClasses}`,
      formFieldLabel: `mb-2 block text-sm font-medium ${isDark ? 'text-[#d4d4d8]' : 'text-[#263c31]'}`,
      formButtonPrimary: `mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#08784f] text-sm font-semibold text-white shadow-none transition-colors hover:bg-[#066343] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${focusRingClasses}`,
      formFieldAction: `text-sm font-semibold hover:underline ${isDark ? 'text-[#4edea3] hover:text-[#71fbc0]' : 'text-[#08784f] hover:text-[#05583d]'}`,
      footer: 'hidden',
      footerActionLink: `font-semibold hover:underline ${linkTextClasses}`,
      footerActionText: `text-sm ${mutedTextClasses}`,
      formFieldInputShowPasswordButton: isDark
        ? 'text-[#a1a1aa] hover:text-[#ededed]'
        : 'text-[#607168] hover:text-[#183127]',
      identityPreviewText: mutedTextClasses,
      identityPreviewEditButton: linkTextClasses,
      alert: 'text-sm text-[#a12626]',
      formFieldWarningText: 'text-xs text-[#8b5a05]',
      formFieldErrorText: `mt-1 text-xs ${isDark ? 'text-[#fca5a5]' : 'text-[#a12626]'}`,
    },
    variables: {
      colorPrimary: '#08784f',
      colorTextOnPrimaryBackground: '#ffffff',
      colorText: text,
      colorTextSecondary: muted,
      colorBackground: surface,
      colorInputBackground: input,
      colorInputText: text,
      borderRadius: '0.75rem',
    },
  };
}

const panelFeatures = [
  { label: 'Discover properties', icon: Compass },
  { label: 'Buy and rent', icon: ShoppingBag },
  { label: 'Book shortlets', icon: CalendarDays },
  { label: 'List and manage properties', icon: ClipboardList },
];

export function AuthLogo({ compact = false }: { compact?: boolean }) {
  return (
    <img
      src="/brand/propatibox-logo.svg"
      alt="PropatiBox"
      className={compact ? 'h-8 w-auto' : 'h-9 w-auto'}
      width="166"
      height="40"
    />
  );
}

export function AuthShowcase({ signUp = false }: { signUp?: boolean }) {
  return (
    <aside className="relative hidden min-h-[100dvh] overflow-hidden bg-[#063b2b] text-white md:flex md:flex-col md:justify-between md:px-5 md:py-6 lg:px-8 lg:py-8 xl:px-10 xl:py-9">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_8%,rgba(100,220,165,.23),transparent_36%),radial-gradient(ellipse_at_4%_84%,rgba(14,119,79,.34),transparent_42%),linear-gradient(145deg,#0b593e_0%,#073b2b_48%,#05251b_100%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:radial-gradient(rgba(255,255,255,.8)_0.6px,transparent_0.6px)] [background-size:7px_7px]" />

      <div className="relative z-10 flex items-center gap-2 text-xs font-medium tracking-[0.04em] text-white/70">
        <ShieldCheck className="h-4 w-4 text-[#a5ebc5]" aria-hidden="true" />
        Nigeria&apos;s verified property marketplace
      </div>

      <div className="relative z-10 my-5 max-w-[34rem] md:my-4 lg:my-6 xl:my-9">
        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a5ebc5]">
          Property, made clearer
        </p>
        <h2 className="max-w-[17ch] text-balance text-[clamp(1.65rem,3.2vw,3.05rem)] font-semibold leading-[1.04] tracking-[-0.045em]">
          {signUp
            ? 'Your property journey starts here.'
            : 'Welcome back to better property management.'}
        </h2>
        <p className="mt-4 max-w-[44ch] text-sm leading-6 text-white/75 xl:text-[15px] xl:leading-7">
          {signUp
            ? 'One platform to discover, manage, rent, sell and oversee properties with greater confidence.'
            : 'Everything you need to manage your properties, tenants, listings and transactions, all in one place.'}
        </p>

        <ul className="mt-5 grid max-w-[33rem] grid-cols-2 gap-x-3 gap-y-2.5 border-t border-white/15 pt-4 text-[11px] font-medium text-white/85 lg:mt-6 lg:gap-x-5 lg:pt-5 lg:text-[12px] xl:text-[13px]">
          {panelFeatures.map(({ label, icon: Icon }) => (
            <li key={label} className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-white/15 bg-white/[0.07] text-[#a5ebc5] lg:h-7 lg:w-7">
                <Icon className="h-3 w-3 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
              </span>
              <span className="leading-5">{label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative z-10">
        <div className="overflow-hidden rounded-xl border border-white/20 bg-[#061c15]/60 p-1.5 shadow-[0_8px_24px_rgba(0,18,12,.22)]">
          <div className="flex h-8 items-center justify-between px-2.5 text-[10px] font-medium tracking-[0.08em] text-white/65">
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8be5b4]" />
              PROPATIBOX WORKSPACE
            </span>
            <span>MY HOME</span>
          </div>
          <div className="overflow-hidden rounded-md bg-[#f7faf8]">
            <img
              src="/images/stitch-tenant-my-home.png"
              alt="PropatiBox property management dashboard preview"
              className="h-[clamp(7.5rem,17vh,11rem)] w-full object-cover object-top lg:h-[clamp(8rem,18vh,12rem)]"
              width="960"
              height="1050"
            />
          </div>
        </div>
        <p className="mt-2.5 text-xs leading-5 text-white/65">
          Your property workspace, with the details in view.
        </p>
      </div>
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
    <div className="auth-experience min-h-[100dvh] w-full overflow-x-hidden bg-[var(--auth-canvas)] text-[var(--auth-ink)]">
      <div className="grid min-h-[100dvh] w-full md:grid-cols-[68fr_32fr] lg:grid-cols-[62fr_38fr]">
        <section className="flex min-h-[100dvh] min-w-0 flex-col px-5 py-4 sm:px-8 sm:py-5 md:px-6 md:py-1 lg:px-8 xl:px-12">
          <header className="mx-auto flex w-full max-w-[760px] shrink-0 items-center justify-between gap-4">
            <Link href="/" aria-label="PropatiBox home" className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-4">
              <AuthLogo />
            </Link>
            <div className="flex items-center gap-3 sm:gap-4">
              <p className="text-right text-[13px] leading-5 text-[var(--auth-muted)] sm:text-sm">
                {signUp ? 'Already have an account?' : "Don't have an account?"}{' '}
                <Link
                  href={signUp ? signInHref : signUpHref}
                  className="font-semibold text-[var(--auth-link)] transition-colors hover:text-[var(--auth-link-hover)] hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2"
                >
                  {signUp ? 'Sign in' : 'Sign up'}
                </Link>
              </p>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
                title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--auth-border)] bg-[var(--auth-card)] text-[var(--auth-muted)] transition-colors hover:bg-[var(--auth-card-hover)] hover:text-[var(--auth-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2"
              >
                {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </header>

          <div id="auth-content" className="mx-auto flex w-full max-w-[620px] flex-1 flex-col justify-center py-5 sm:py-6 md:py-2">
            {children}
          </div>

          <footer className="mx-auto flex w-full max-w-[760px] shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--auth-border)] pt-3 text-[11px] leading-5 text-[var(--auth-muted-soft)] sm:text-xs">
            <span>© 2026 PropatiBox</span>
            {!signUp && (
              <nav aria-label="Legal" className="flex items-center gap-3">
                <Link href="/terms-of-agreement" className="hover:text-[var(--auth-link)] hover:underline">Terms</Link>
                <Link href="/privacy-policy" className="hover:text-[var(--auth-link)] hover:underline">Privacy</Link>
                <Link href="/cookies" className="hover:text-[var(--auth-link)] hover:underline">Cookies</Link>
              </nav>
            )}
          </footer>
        </section>

        <AuthShowcase signUp={signUp} />
      </div>
    </div>
  );
}

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="w-full rounded-xl border border-[var(--auth-card-border)] bg-[var(--auth-card)] p-5 shadow-[0_4px_8px_rgba(15,54,37,.05)] dark:shadow-[0_4px_12px_rgba(0,0,0,.24)] sm:p-7">
      {children}
    </div>
  );
}

export function AuthProgress({ step, onStepOne }: { step: 1 | 2; onStepOne: () => void }) {
  return (
    <nav aria-label="Registration progress" className="mb-4 flex items-center gap-2.5 sm:mb-4 sm:gap-3">
      <button
        type="button"
        onClick={onStepOne}
        aria-current={step === 1 ? 'step' : undefined}
        className={`flex min-w-0 items-center gap-2 text-left text-xs focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2 sm:text-[13px] ${step === 1 ? 'font-semibold text-[var(--auth-link)]' : 'text-[var(--auth-muted)] hover:text-[var(--auth-link)]'}`}
      >
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] ${step === 1 ? 'border-[#08784f] bg-[#08784f] text-white' : 'border-[var(--auth-link)] bg-[var(--auth-selected)] text-[var(--auth-link)]'}`}>
          {step === 1 ? '1' : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
        </span>
        <span className="truncate">Choose account type</span>
      </button>
      <span className={`h-px min-w-4 flex-1 ${step === 2 ? 'bg-[#08784f]' : 'bg-[var(--auth-border)]'}`} aria-hidden="true" />
      <span
        aria-current={step === 2 ? 'step' : undefined}
        className={`flex shrink-0 items-center gap-2 text-xs sm:text-[13px] ${step === 2 ? 'font-semibold text-[var(--auth-link)]' : 'text-[var(--auth-muted)]'}`}
      >
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] ${step === 2 ? 'border-[#08784f] bg-[#08784f] text-white' : 'border-[var(--auth-check-border)] bg-[var(--auth-card)] text-[var(--auth-muted)]'}`}>2</span>
        <span>Create your account</span>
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
      className={`group relative flex min-h-[122px] min-w-0 flex-col items-start rounded-lg border p-3 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2 sm:min-h-[122px] sm:p-3 ${selected ? 'border-[var(--auth-link)] bg-[var(--auth-selected)] shadow-[inset_0_0_0_1px_var(--auth-link)]' : 'border-[var(--auth-border)] bg-[var(--auth-card)] hover:-translate-y-0.5 hover:border-[var(--auth-link)] hover:bg-[var(--auth-card-hover)]'} active:translate-y-0`}
    >
      <span className={`mb-2.5 grid h-7 w-7 place-items-center rounded-md transition-colors ${selected ? 'bg-[#08784f] text-white' : 'bg-[var(--auth-icon-bg)] text-[var(--auth-link)] group-hover:bg-[var(--auth-icon-hover)]'}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="pr-7 text-[13px] font-semibold leading-5 text-[var(--auth-ink)] sm:text-sm">{role.title}</span>
      <span className="mt-0.5 text-[11.5px] leading-[1.35] text-[var(--auth-muted-strong)] sm:text-xs">{role.description}</span>
      <span className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border ${selected ? 'border-[#08784f] bg-[#08784f] text-white' : 'border-[var(--auth-check-border)] bg-[var(--auth-check-bg)] text-transparent group-hover:border-[var(--auth-link)]'}`}>
        <Check className="h-3 w-3" aria-hidden="true" />
      </span>
    </button>
  );
}

export function ContinueButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#08784f] px-5 text-sm font-semibold text-white transition-[background-color,transform,opacity] hover:bg-[#066343] active:scale-[.99] disabled:cursor-not-allowed disabled:bg-[var(--auth-disabled-bg)] disabled:text-[var(--auth-disabled-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2"
    >
      {children}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-8 items-center gap-2 text-sm font-medium text-[var(--auth-muted)] transition-colors hover:text-[var(--auth-link)] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back to account type
    </button>
  );
}
