'use client';

import { SignIn } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import { useTheme } from '@/components/providers/ThemeProvider';
import {
  AuthCard,
  AuthFrame,
  getAuthClerkAppearance,
} from '@/components/auth/AuthExperience';

export default function SignInPage() {
  const searchParams = useSearchParams();
  const { resolvedTheme } = useTheme();
  const redirectUrl = searchParams.get('redirect_url') || '/dashboard';
  const signUpHref = `/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`;
  const clerkAppearance = getAuthClerkAppearance(resolvedTheme === 'dark');

  return (
    <AuthFrame signUpHref={signUpHref}>
      <section aria-labelledby="signin-heading" className="mx-auto w-full max-w-[460px]">
        <h1 id="signin-heading" className="text-[2rem] font-semibold leading-tight tracking-[-0.045em] text-[var(--auth-ink)] sm:text-[2.25rem]">
          Welcome back
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--auth-muted-strong)] sm:text-[15px]">
          Sign in to access your PropatiBox account.
        </p>
        <p className="mt-1 text-sm leading-6 text-[var(--auth-muted-soft)]">
          Enter your email address to continue securely.
        </p>

        <div className="mt-6">
          <AuthCard>
            <SignIn
              appearance={clerkAppearance}
              routing="path"
              path="/sign-in"
              signUpUrl={signUpHref}
              fallbackRedirectUrl={redirectUrl}
              forceRedirectUrl={redirectUrl}
            />
          </AuthCard>
        </div>
      </section>
    </AuthFrame>
  );
}
