'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Cookie, Info, Shield, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type CookiePreferences = {
  necessary: boolean;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
};

export interface CookiePanelProps {
  title?: string;
  message?: string;
  acceptText?: string;
  customizeText?: string;
  icon?: 'cookie' | 'shield' | 'info';
  className?: string;
  privacyHref?: string;
  termsHref?: string;
}

const CONSENT_KEY = 'cookie-consent';
const LEGACY_CONSENT_KEY = 'cookieconsent';
const PREFERENCES_KEY = 'cookie-preferences';

const defaultPreferences: CookiePreferences = {
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
};

function CookiePanel({
  title = 'This site uses cookies',
  message = 'We use cookies to enhance your experience.',
  acceptText = 'Accept all',
  customizeText = 'Customize',
  icon = 'cookie',
  className,
  privacyHref = '/cookies',
  termsHref = '/terms-of-agreement',
}: CookiePanelProps) {
  const [visible, setVisible] = useState(false);
  const [render, setRender] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState<CookiePreferences>(defaultPreferences);
  const [preferencesHeight, setPreferencesHeight] = useState(0);
  const preferencesRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const storedConsent = localStorage.getItem(CONSENT_KEY) ?? localStorage.getItem(LEGACY_CONSENT_KEY);

    if (!storedConsent) {
      setRender(true);
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }

    const storedPreferences = localStorage.getItem(PREFERENCES_KEY);
    if (storedPreferences) {
      try {
        const parsed = JSON.parse(storedPreferences) as Partial<CookiePreferences>;
        setPreferences({ ...defaultPreferences, ...parsed, necessary: true });
      } catch {
        // Ignore malformed client storage and keep the safe defaults.
      }
    }
  }, []);

  useEffect(() => {
    if (showPreferences && preferencesRef.current) {
      setPreferencesHeight(preferencesRef.current.scrollHeight);
    } else {
      setPreferencesHeight(0);
    }
  }, [showPreferences, preferences]);

  useEffect(() => () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  }, []);

  const dismiss = (consent?: 'true' | 'false') => {
    if (consent) {
      localStorage.setItem(CONSENT_KEY, consent);
      localStorage.setItem(LEGACY_CONSENT_KEY, consent === 'true' ? 'accepted' : 'declined');
    }

    setVisible(false);
    hideTimerRef.current = setTimeout(() => setRender(false), 300);
  };

  const savePreferences = () => {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    localStorage.setItem(CONSENT_KEY, 'true');
    localStorage.setItem(LEGACY_CONSENT_KEY, 'accepted');
    setShowPreferences(false);
    dismiss('true');
  };

  if (!render) return null;

  const Icon = icon === 'shield' ? Shield : icon === 'info' ? Info : Cookie;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-live="polite"
      aria-label="Cookie consent"
      className="fixed right-4 bottom-4 z-50 w-[360px] max-w-[calc(100vw-2rem)] md:right-6 md:bottom-6"
    >
      <div
        className={cn(
          'relative flex flex-col gap-3 rounded-xl border border-border/70 bg-card/95 p-4 text-card-foreground shadow-xl backdrop-blur',
          visible ? 'animate-in fade-in slide-in-from-bottom-8' : 'animate-out fade-out slide-out-to-bottom-8',
          'duration-300 ease-out',
          className,
        )}
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
            <Icon className="size-5" aria-hidden="true" />
          </span>

          <h2 className="text-sm font-semibold leading-5">{title}</h2>

          <button
            type="button"
            onClick={() => dismiss()}
            className="ml-auto inline-flex size-8 items-center justify-center rounded-md hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Close cookie banner"
          >
            <X className="size-4 text-muted-foreground" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs leading-5 text-muted-foreground">
          {message} See our{' '}
          <a href={privacyHref} className="underline underline-offset-4 hover:text-foreground">
            Privacy Policy
          </a>{' '}
          and{' '}
          <a href={termsHref} className="underline underline-offset-4 hover:text-foreground">
            Terms &amp; Conditions
          </a>
          .
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreferences((open) => !open)}
            className="flex items-center gap-1 rounded-md border border-border/70 bg-muted px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-expanded={showPreferences}
            aria-controls="cookie-preferences-inline"
          >
            {customizeText}
            {showPreferences ? <ChevronUp className="size-3" aria-hidden="true" /> : <ChevronDown className="size-3" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => dismiss('true')}
            className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {acceptText}
          </button>
        </div>

        <div
          id="cookie-preferences-inline"
          ref={preferencesRef}
          style={{ height: preferencesHeight ? `${preferencesHeight}px` : 0 }}
          className="overflow-hidden transition-[height] duration-300 ease-out will-change-[height]"
        >
          {showPreferences && (
            <div className="mt-2 flex flex-col gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
              <PreferenceRow
                title="Strictly necessary"
                description="Required for site functionality."
                field="necessary"
                preferences={preferences}
                setPreferences={setPreferences}
                locked
              />
              <PreferenceRow
                title="Functional"
                description="Remembers your preferences."
                field="functional"
                preferences={preferences}
                setPreferences={setPreferences}
              />
              <PreferenceRow
                title="Analytics"
                description="Helps us improve the site."
                field="analytics"
                preferences={preferences}
                setPreferences={setPreferences}
              />
              <PreferenceRow
                title="Marketing"
                description="Personalized ads."
                field="marketing"
                preferences={preferences}
                setPreferences={setPreferences}
              />

              <div className="mt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreferences(false)}
                  className="rounded-md border border-border bg-muted px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={savePreferences}
                  className="rounded-md bg-primary px-2.5 py-1 text-xs text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Save preferences
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type PreferenceRowProps = {
  title: string;
  description: string;
  field: keyof CookiePreferences;
  preferences: CookiePreferences;
  setPreferences: React.Dispatch<React.SetStateAction<CookiePreferences>>;
  locked?: boolean;
};

function PreferenceRow({ title, description, field, preferences, setPreferences, locked = false }: PreferenceRowProps) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border p-2">
      <button
        type="button"
        disabled={locked}
        onClick={() => !locked && setPreferences((current) => ({ ...current, [field]: !current[field] }))}
        className={cn(
          'mt-0.5 inline-flex size-5 items-center justify-center rounded border',
          locked
            ? 'cursor-not-allowed border-border bg-muted text-muted-foreground'
            : 'cursor-pointer border-border bg-background hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        )}
        aria-pressed={preferences[field]}
        aria-label={`${title} cookie preference`}
      >
        {preferences[field] && <Check className="size-4" aria-hidden="true" />}
      </button>

      <div className="flex-1">
        <div className="text-xs font-medium">
          {title}{' '}
          {locked && <span className="text-[10px] text-muted-foreground">(required)</span>}
        </div>
        <p className="mt-0.5 text-[10px] text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

export function CookieConsent() {
  return <CookiePanel />;
}

export { CookiePanel };
