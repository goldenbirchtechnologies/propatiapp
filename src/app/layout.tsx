import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { getLocale, getMessages, getTimeZone, getTranslations } from 'next-intl/server';
import { LanguageProvider } from '@/components/features/localization/locale-switcher';
import './globals.css';
import '@/components/ui/specular-button.css';
import { Providers } from '@/components/providers';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from '@/components/ui/toaster';
import { Toaster as SonnerToaster } from '@/components/ui/sonner';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { cn } from "@/lib/utils";
import { CookieConsent } from '@/components/cookie-consent';
import Topography from '@/components/Topography';

const inter = localFont({
  src: [
    { path: './fonts/inter-latin-400-normal.27ae72da.woff2', weight: '400', style: 'normal' },
    { path: './fonts/inter-latin-600-normal.87d718a2.woff2', weight: '600', style: 'normal' },
    { path: './fonts/inter-latin-ext-400-normal.5b02c69a.woff2', weight: '400', style: 'normal' },
    { path: './fonts/inter-latin-ext-600-normal.88feb9e4.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-inter',
  display: 'swap',
  fallback: ['system-ui', 'ui-sans-serif', 'sans-serif'],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  const locale = await getLocale();
  return {
    title: {
      default: t('title'),
      template: '%s - PropatiBox',
    },
    description: t('description'),
    keywords: ['property management', 'real estate', 'Nigeria', 'Lagos', 'rent', 'sale', 'verified properties', 'PropatiBox'],
    authors: [{ name: 'PropatiBox' }],
    creator: 'PropatiBox',
    publisher: 'PropatiBox',
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'http://localhost:3000'),
    alternates: {
      canonical: '/',
    },
    openGraph: {
      type: 'website',
      locale: locale + '_NG',
      url: '/',
      siteName: 'PropatiBox',
      title: t('title'),
      description: t('description'),
      images: [
        {
          url: '/brand/propatibox-logo-dark.jpg',
          width: 1200,
          height: 630,
          alt: t('title'),
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: t('title'),
      description: t('description'),
      images: ['/brand/propatibox-logo-dark.jpg'],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'background' },
    { media: '(prefers-color-scheme: dark)', color: 'foreground' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [locale, messages, timeZone, t] = await Promise.all([getLocale(), getMessages(), getTimeZone(), getTranslations('common')]);

  return (
    <html
      lang={locale} dir="ltr"
      className={cn("antialiased", inter.variable)}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" type="image/x-icon" sizes="any" href="/favicon.ico" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" sizes="192x192" href="/icon-192.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/icon-512.png" />
        <link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml" />
        <link rel="alternate" type="application/rss+xml" title="RSS" href="/feed.xml" />
        <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
        <meta name="theme-color" content="#8CC63F" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="PropatiBox" />
        {/* Render-blocking so the `dark` class lands before first paint and
            ThemeProvider never has to correct it after hydration. */}
        <script src="/theme-init.js" />
      </head>
      <body className="bg-background text-foreground min-h-screen flex flex-col antialiased tracking-body-md">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-foreground focus:text-background focus:rounded-md">{t('skip')}</a>
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10,
            opacity: 0.24,
            pointerEvents: 'none',
          }}
        >
          <Topography
            color="#08e109"
            lineCount={22}
            lineWidth={1.2}
            elevation={1}
            foreground={0.2}
            tilt={32}
            speed={0.25}
            direction="forward"
            glow={0.6}
            depthOfField={0.4}
            fog={0.35}
            hoverEffect="lift"
            clickEffect="pulse"
            dpr={undefined}
            style={undefined}
          />
        </div>
        <LanguageProvider locale={locale} messages={messages} timeZone={timeZone}>
        <TooltipProvider>
        <ThemeProvider>
        <Providers>
          <main id="main-content" className="flex-1">
            <ErrorBoundary>
              {children}
            </ErrorBoundary>
          </main>
          <Toaster />
          <SonnerToaster position="bottom-left" />
          <CookieConsent />
          <script src="/push.js" defer />
        </Providers>
        </ThemeProvider>
        </TooltipProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
