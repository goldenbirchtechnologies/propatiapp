'use client';

import { SignIn } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import {
  AUTH_CLERK_APPEARANCE,
  AuthCard,
  AuthFrame,
} from '@/components/auth/AuthExperience';

export default function SignInPage() {
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect_url') || '/dashboard';
  const signUpHref = `/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`;

  return (
    <AuthFrame signUpHref={signUpHref}>
      <section aria-labelledby="signin-heading" className="mx-auto w-full max-w-[460px]">
        <h1 id="signin-heading" className="text-[2rem] font-semibold leading-tight tracking-[-0.045em] text-[#183127] sm:text-[2.25rem]">
          Welcome back
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#5e7066] sm:text-[15px]">
          Sign in to access your PropatiBox account.
        </p>
        <p className="mt-1 text-sm leading-6 text-[#687a70]">
          Enter your email address to continue securely.
        </p>

        <div className="mt-6">
          <AuthCard>
            <SignIn
              appearance={AUTH_CLERK_APPEARANCE}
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
