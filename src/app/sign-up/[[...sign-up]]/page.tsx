'use client';

import { useState, type KeyboardEvent } from 'react';
import { SignUp } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import { useTheme } from '@/components/providers/ThemeProvider';
import {
  AUTH_ROLES,
  AuthCard,
  AuthFrame,
  AuthProgress,
  BackButton,
  ContinueButton,
  getAuthClerkAppearance,
  RoleCard,
  type AuthRole,
} from '@/components/auth/AuthExperience';

function isAuthRole(role: string | null): role is AuthRole {
  return Boolean(role && AUTH_ROLES.some((item) => item.id === role));
}

export default function SignUpPage() {
  const searchParams = useSearchParams();
  const { resolvedTheme } = useTheme();
  const redirectUrl = searchParams.get('redirect_url') || '/onboarding';
  const initialRole = searchParams.get('role');
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedRole, setSelectedRole] = useState<AuthRole | null>(
    isAuthRole(initialRole) ? initialRole : null,
  );
  const [agreed, setAgreed] = useState(false);
  const role = AUTH_ROLES.find((item) => item.id === selectedRole);
  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`;
  const signUpRedirect = `${redirectUrl}${redirectUrl.includes('?') ? '&' : '?'}role=${encodeURIComponent(selectedRole ?? 'tenant')}`;
  const clerkAppearance = getAuthClerkAppearance(resolvedTheme === 'dark');

  function handleRoleKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % AUTH_ROLES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + AUTH_ROLES.length) % AUTH_ROLES.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = AUTH_ROLES.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextRole = AUTH_ROLES[nextIndex];
    setSelectedRole(nextRole.id);
    document.getElementById(`account-type-${nextRole.id}`)?.focus();
  }

  return (
    <AuthFrame signUp signInHref={signInHref}>
      <div>
        <AuthProgress step={step} onStepOne={() => setStep(1)} />

        {step === 1 ? (
          <section aria-labelledby="signup-heading">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--auth-link)]">
              Get started with PropatiBox
            </p>
            <h1 id="signup-heading" className="text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] text-[var(--auth-ink)] sm:text-[2rem]">
              How will you use PropatiBox?
            </h1>
            <p className="mt-2 max-w-[54ch] text-sm leading-6 text-[var(--auth-muted-strong)] sm:text-[15px]">
              Choose your primary account type. We&apos;ll personalise your workspace and onboarding experience.
            </p>

            <div
              role="radiogroup"
              aria-label="Choose your primary account type"
              className="mt-4 grid grid-cols-1 gap-2.5 min-[520px]:grid-cols-2 sm:mt-4 sm:gap-3"
            >
              {AUTH_ROLES.map((item, index) => (
                <RoleCard
                  key={item.id}
                  role={item}
                  selected={selectedRole === item.id}
                  tabIndex={selectedRole === item.id || (!selectedRole && index === 0) ? 0 : -1}
                  onSelect={() => setSelectedRole(item.id)}
                  onKeyDown={(event) => handleRoleKeyDown(event, index)}
                />
              ))}
            </div>

            <div className="mt-4 flex items-start gap-3">
              <input
                id="signup-terms"
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                required
                aria-describedby="signup-terms-note"
                className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer rounded border-[var(--auth-check-border)] accent-[#08784f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-focus)] focus-visible:ring-offset-2"
              />
              <label htmlFor="signup-terms" className="cursor-pointer text-[12px] leading-[1.65] text-[var(--auth-muted-strong)] sm:text-[13px]">
                I agree to the{' '}
                <a href="/terms-of-agreement" className="font-semibold text-[var(--auth-link)] underline-offset-2 hover:underline">Terms &amp; Conditions</a>,{' '}
                <a href="/privacy-policy" className="font-semibold text-[var(--auth-link)] underline-offset-2 hover:underline">Privacy Policy</a> and{' '}
                <a href="/cookies" className="font-semibold text-[var(--auth-link)] underline-offset-2 hover:underline">Cookie Policy</a>.
              </label>
            </div>

            <p id="signup-terms-note" aria-live="polite" className="ml-[30px] mt-1 min-h-4 text-[11px] leading-4 text-[var(--auth-note)]">
              {!selectedRole
                ? 'Choose an account type and accept the policies to continue.'
                : !agreed
                  ? 'Accept the policies to continue.'
                  : ''}
            </p>

            <aside className="mt-4 rounded-lg border border-[var(--auth-border)] bg-[var(--auth-panel-bg)] px-3.5 py-3 sm:mt-4 sm:px-4">
              <p className="text-[12px] font-semibold leading-5 text-[var(--auth-panel-ink)] sm:text-[13px]">
                One account. More ways to use PropatiBox.
              </p>
              <p className="mt-0.5 text-[11.5px] leading-[1.5] text-[var(--auth-panel-muted)] sm:text-xs">
                Your primary account type determines your onboarding experience. Supported property activities can be added as your needs grow.
              </p>
            </aside>

            <div className="mt-4">
              <ContinueButton disabled={!selectedRole || !agreed} onClick={() => setStep(2)}>
                Continue to account creation
              </ContinueButton>
            </div>
          </section>
        ) : (
          <section aria-labelledby="signup-create-heading">
            <BackButton onClick={() => setStep(1)} />
            <div className="mt-5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--auth-link)]">
                Step 2 of 2
              </p>
              <h1 id="signup-create-heading" className="text-[1.75rem] font-semibold leading-tight tracking-[-0.04em] text-[var(--auth-ink)] sm:text-[2rem]">
                Create your account
              </h1>
              <p className="mt-2 text-sm leading-6 text-[var(--auth-muted-strong)] sm:text-[15px]">
                You&apos;re setting up a workspace for your property journey.
              </p>
              <p className="mt-3 inline-flex rounded-md bg-[var(--auth-selected)] px-2.5 py-1.5 text-xs font-semibold text-[var(--auth-link)]">
                Account type: {role?.title ?? 'Tenant'}
              </p>
            </div>

            <div className="mt-5">
              <AuthCard>
                <SignUp
                  appearance={clerkAppearance}
                  routing="path"
                  path="/sign-up"
                  signInUrl={signInHref}
                  fallbackRedirectUrl={redirectUrl}
                  forceRedirectUrl={signUpRedirect}
                />
              </AuthCard>
            </div>
          </section>
        )}
      </div>
    </AuthFrame>
  );
}
