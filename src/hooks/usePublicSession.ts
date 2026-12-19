'use client';

import { useAuth, useUser } from '@clerk/nextjs';

// Providers omits ClerkProvider when there is no publishable key. Public
// discovery can still render as a guest. APIs always authenticate separately.
function useGuestSession() {
  return { userId: null, isSignedIn: false } as const;
}

export const usePublicSession = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ? useAuth
  : useGuestSession;

function useGuestUser() {
  return { user: null, isSignedIn: false, isLoaded: true } as const;
}

export const usePublicUser = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? useUser : useGuestUser;
