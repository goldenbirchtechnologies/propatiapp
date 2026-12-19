'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { useEntrance } from '@/hooks/useEntrance';
import { useState, type KeyboardEvent } from 'react';
import { SignUp } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import { safeAuthDestination } from '@/lib/urls';
import { useTheme } from '@/components/providers/ThemeProvider';
import {
  AUTH_ROLES,
  AuthLoading,
  AuthFrame,
  AuthProgress,
  ContinueButton,
  getAuthClerkAppearance,
  RoleCard,
  type AuthRole,
} from '@/components/auth/AuthExperience';
import styles from '@/components/auth/AuthExperience.module.css';

function isAuthRole(role: string | null): role is AuthRole {
  return Boolean(role && AUTH_ROLES.some((item) => item.id === role));
}

export default function SignUpPage() {
  const copyText = useTranslations();
  const preferredLanguage = useLocale();
  const localLabel = useStaticLabel();

  const searchParams = useSearchParams();
  const { resolvedTheme } = useTheme();
  const redirectUrl = safeAuthDestination(searchParams.get('redirect_url'), '/onboarding');
  const initialRole = searchParams.get('role');
  const [step, setStep] = useState<1 | 2>(1);
  const stepRef = useEntrance<HTMLElement>('step', step);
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
      <AuthProgress step={step} onStepOne={() => setStep(1)} />

      {step === 1 ? (
        <section ref={stepRef} aria-labelledby="signup-heading">
          <h1 id="signup-heading" className={styles.heading}>{copyText('authentication.chooseYourAccountType')}</h1>
          <p className={styles.intro}>{copyText('authentication.howWillYouUsePropatiboxMostOften')}</p>

          <div role="radiogroup" aria-labelledby="signup-heading" className={styles.roles}>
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

          <div className={styles.terms}>
            <input
              id="signup-terms"
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              required
            />
            <label htmlFor="signup-terms">
              {copyText('authentication.iAgreeToThe')}{' '}
              <a href="/terms-of-agreement" className={styles.link}>{copyText('authentication.termsAndConditions')}</a>,{' '}
              <a href="/privacy-policy" className={styles.link}>{copyText('navigation.privacyPolicy')}</a> {copyText('authentication.and')}{' '}
              <a href="/cookies" className={styles.link}>{copyText('authentication.cookiePolicy')}</a>.
            </label>
          </div>

          <ContinueButton disabled={!selectedRole || !agreed} onClick={() => setStep(2)} />
        </section>
      ) : (
        <section ref={stepRef} aria-labelledby="signup-create-heading">
          <h1 id="signup-create-heading" className={styles.heading}>{copyText('authentication.createYourAccount')}</h1>
          <p className={styles.subtitle}>
            {localLabel(role?.title)}{' · '}
            <button type="button" className={styles.link} onClick={() => setStep(1)}>
              {copyText('authentication.changeAccountType')}
            </button>
          </p>
          <SignUp
            unsafeMetadata={{preferredLanguage}}
            appearance={clerkAppearance}
            fallback={<AuthLoading />}
            routing="path"
            path="/sign-up"
            signInUrl={signInHref}
            fallbackRedirectUrl={redirectUrl}
            forceRedirectUrl={signUpRedirect}
          />
        </section>
      )}
    </AuthFrame>
  );
}
