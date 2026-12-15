export const languages = { en: 'English', yo: 'Yorùbá', ha: 'Hausa', ig: 'Igbo' } as const;
export type Language = keyof typeof languages;
export const languageCookie = 'propati_language';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

export function resolveLanguage(profile?: unknown, visitor?: unknown): Language {
  if (isLanguage(profile)) return profile;
  return isLanguage(visitor) ? visitor : 'en';
}

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 365 * 86400,
} as const;

export function regionalTag(language: Language) {
  return language + '-NG';
}

// Only seed new profiles. Browser-supplied metadata cannot change roles or existing preferences.
export function signupLanguage(metadata: unknown): Language {
  const value = metadata && typeof metadata === 'object' && 'preferredLanguage' in metadata
    ? metadata.preferredLanguage : undefined;
  return resolveLanguage(value);
}
