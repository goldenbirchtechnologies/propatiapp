'use client';

import { useClerkLanguage } from '@/i18n/clerk';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClerkProvider, useAuth } from '@clerk/nextjs';

function RefreshAccountLanguage() {
  const { isLoaded, userId } = useAuth();
  const previous = useRef<string | null | undefined>(undefined);
  const router = useRouter();
  useEffect(() => {
    if (!isLoaded) return;
    if (previous.current !== undefined && userId !== previous.current) router.refresh();
    previous.current = userId;
  }, [isLoaded, userId, router]);
  return null;
}

function getQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(getQueryClient);

  const localization = useClerkLanguage();
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';

  if (clerkKey) {
    return (
      <ClerkProvider
        localization={localization}
        publishableKey={clerkKey}
        signInFallbackRedirectUrl={process.env.NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL || '/dashboard'}
        signUpFallbackRedirectUrl={process.env.NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL || '/onboarding'}
        signInUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || '/sign-in'}
        signUpUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL || '/sign-up'}
      >
        <RefreshAccountLanguage />
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </ClerkProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
