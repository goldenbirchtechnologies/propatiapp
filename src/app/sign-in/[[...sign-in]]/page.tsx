'use client';

import { useTranslations } from 'next-intl';
import { SignIn } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import { safeAuthDestination } from '@/lib/urls';
import { useTheme } from '@/components/providers/ThemeProvider';
import {
  AuthFrame,
  AuthLoading,
  getAuthClerkAppearance,
} from '@/components/auth/AuthExperience';
import styles from '@/components/auth/AuthExperience.module.css';

export default function SignInPage() {
  const copyText = useTranslations();

  const searchParams = useSearchParams();
  const { resolvedTheme } = useTheme();
  const redirectUrl = safeAuthDestination(searchParams.get('redirect_url'), '/dashboard');
  const signUpHref = `/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`;

  return (
    <AuthFrame signUpHref={signUpHref}>
      <section aria-labelledby="signin-heading">
        <h1 id="signin-heading" className={styles.heading}>{copyText('authentication.welcomeBack')}</h1>
        <p className={styles.subtitle}>{copyText('authentication.signInToYourPropatiboxAccount')}</p>
        <SignIn
          appearance={getAuthClerkAppearance(resolvedTheme === 'dark')}
          fallback={<AuthLoading />}
          routing="path"
          path="/sign-in"
          signUpUrl={signUpHref}
          fallbackRedirectUrl={redirectUrl}
          forceRedirectUrl={redirectUrl}
        />
      </section>
    </AuthFrame>
  );
}
