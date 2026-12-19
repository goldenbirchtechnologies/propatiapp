"use client";

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { accountDestinations } from '@/lib/portal-context';
import { usePathname } from "next/navigation";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { useClerk, useUser } from "@clerk/nextjs";
import { usePublicSession } from "@/hooks/usePublicSession";
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight, ArrowUp, ArrowUpRight, ChevronDown, Heart, LogOut, Menu, MessageSquare,
  Moon, MoveUpRight, Settings2, Sun, UserRound, X,
} from 'lucide-react';
import { useTheme } from '@/components/providers/ThemeProvider';
import PropatiBoxLogo from '@/components/brand/PropatiBoxLogo';
import { directory, discovery, PublicNavigation, usePublicDestination } from './public-navigation';
import styles from './stitch-layout.module.css';

type Destinations = ReturnType<typeof accountDestinations>;

function useAccountDestinations(userId: string | undefined | null) {
  const [state, setState] = useState<{ userId: string; links: Destinations }>();
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    fetch('/api/auth/me', { signal: controller.signal, cache: 'no-store' })
      .then(async response => response.ok ? (await response.json()).workspace : null)
      .then(links => {
        if (links && !controller.signal.aborted) setState({ userId, links });
      })
      .catch(() => { /* The dashboard root can still resolve the current role. */ });
    return () => controller.abort();
  }, [userId]);
  return state && state.userId === userId ? state.links : undefined;
}

function Brand() {
  return (
    <PropatiBoxLogo
      size="md"
      className={styles.brand}
      textClassName={styles.wordmark}
    />
  );
}

function AccountMenu({ paths }: { paths?: Destinations }) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const { user } = useUser();
  const { signOut } = useClerk();
  const firstName = user?.firstName || user?.fullName?.split(" ")[0] || copyText('navigation.account');
  const links = [
    { href: paths?.dashboard ?? "/dashboard", label: "Dashboard", icon: MoveUpRight },
    { href: "/saved", label: "Saved properties", icon: Heart },
    { href: paths?.profile, label: "Profile", icon: UserRound },
    { href: paths?.messages, label: "Messages", icon: MessageSquare },
    { href: paths?.properties, label: "My properties", icon: Settings2 },
  ];

  return (
    <Dropdown.Root>
      <Dropdown.Trigger className={styles.account} aria-label={copyText('about.accountMenu', {name: firstName})}>
        {user?.imageUrl ? (
          <img src={user.imageUrl} alt="" width={30} height={30} />
        ) : (
          <UserRound size={18} aria-hidden />
        )}
        <span>{firstName}</span>
        <ChevronDown size={15} aria-hidden />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={10} collisionPadding={12} className={styles.menu}>
          <Dropdown.Label className={styles.accountInfo}>
            <strong>{user?.fullName || copyText('navigation.yourAccount')}</strong>
            {user?.primaryEmailAddress?.emailAddress}
          </Dropdown.Label>
          <Dropdown.Separator className={styles.divider} />
          {links.map(({ href, label, icon: Icon }) => href && (
            <Dropdown.Item asChild key={href}>
              <Link href={href} className={styles.menuItem}>
                <Icon size={17} aria-hidden />{localLabel(label)}
              </Link>
            </Dropdown.Item>
          ))}
          <Dropdown.Separator className={styles.divider} />
          <Dropdown.Item className={styles.menuItem} onSelect={() => void signOut({ redirectUrl: "/" })}>
            <LogOut size={17} aria-hidden />{copyText('navigation.signOut')}
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function ThemeButton() {
  const t = useTranslations('navigation');
  const { resolvedTheme, toggleTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const Icon = dark ? Sun : Moon;
  const label = t(dark ? 'lightMode' : 'darkMode');
  return (
    <button type="button" onClick={toggleTheme} aria-label={label} title={label} className={styles.theme}>
      <Icon size={19} aria-hidden />
    </button>
  );
}

function Illustration({ art, small = false }: { art: string; small?: boolean }) {
  return (
    <Image src={'/images/open-house/' + art + '.webp'} alt="" width={small ? 52 : 240}
      height={small ? 52 : 240} priority={small} draggable={false} />
  );
}

function NavigationMenu({ listHref, action, guest }: { listHref: string; action: string; guest: boolean }) {
  const t = useTranslations('navigation');
  const path = usePathname();
  const active = usePublicDestination();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(directory[0].links[0]);
  const current = directory.flatMap(group => group.links).find(link => link.href === active);
  useEffect(() => setOpen(false), [path]);

  return (
    <Dialog.Root open={open} onOpenChange={next => {
      if (next) setPreview(current ?? directory[0].links[0]);
      setOpen(next);
    }}>
      <Dialog.Trigger className={styles.more} aria-label={t('openNavigationMenu')}
        data-active={!!current && !discovery.some(link => link.href === active)}
        data-secondary={discovery.slice(3).some(link => link.href === active)}>
        <span><Menu size={21} aria-hidden /></span>
        {t('more')}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.shade} />
        <Dialog.Content className={styles.directory} aria-describedby={undefined}>
          <Dialog.Title className="sr-only">{t('mainNavigation')}</Dialog.Title>
          <div className={styles.directoryHead}>
            <Dialog.Close asChild>
              <button aria-label={t('closeMenu')} type="button" className={styles.close}>
                <X size={22} aria-hidden />
              </button>
            </Dialog.Close>
            <div className={styles.preferences}>
              <LocaleSwitcher id="directory-language" />
              <ThemeButton />
            </div>
          </div>
          <div className={styles.index}>
            {directory.map(group => (
              <nav key={group.title} aria-label={t(group.title)}>
                <h2>{t(group.title)}</h2>
                {group.links.map(link => (
                  <Dialog.Close key={link.href} asChild>
                    <Link href={link.href} prefetch={false}
                      onFocus={() => setPreview(link)} onMouseEnter={() => setPreview(link)}
                      aria-current={active === link.href ? 'page' : undefined}>
                      <Illustration art={link.art} />
                      {t(link.label)}
                      <ArrowUpRight size={17} aria-hidden />
                    </Link>
                  </Dialog.Close>
                ))}
              </nav>
            ))}
            <div className={styles.preview} aria-hidden="true">
              <Illustration key={preview.art} art={preview.art} />
              <span>{t(preview.label)}</span>
            </div>
          </div>
          <div className={styles.directoryFoot}>
            <Dialog.Close asChild><Link href={listHref}>{action} <ArrowUpRight size={18} /></Link></Dialog.Close>
            {guest && <>
              <Dialog.Close asChild><Link href="/sign-in">{t('signIn')}</Link></Dialog.Close>
              <Dialog.Close asChild><Link href="/sign-up">{t('getStarted')}</Link></Dialog.Close>
            </>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function StitchHeader() {
  const t = useTranslations('navigation');
  const active = usePublicDestination();
  const { userId, isSignedIn } = usePublicSession();
  const paths = useAccountDestinations(userId);
  const action = t(userId && !paths?.create ? 'dashboard' : 'listProperty');
  const listHref = userId ? paths?.create ?? paths?.dashboard ?? '/dashboard' : '/sign-up?role=landlord';
  const marker = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    if (!marker.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting));
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={marker} aria-hidden="true" className={styles.marker} />
      <header className={styles.header} data-compact={compact}>
        <div className={styles.strip}>
          <div className={styles.bar}>
            <Brand />
            <nav className={styles.nav} aria-label={t('propertyDiscovery')}>
              {discovery.map(({ label, href, art }) => (
                <Link href={href} key={href} aria-current={href === active ? 'page' : undefined} data-art={art}>
                  <Illustration art={art} small />
                  <span>{t(label)}</span>
                </Link>
              ))}
            </nav>
            <div className={styles.utilities}>
              <div className={styles.actions}>
                <Link href={listHref} className={styles.list}>{action}<ArrowUpRight size={16} aria-hidden /></Link>
                <LocaleSwitcher id="public-language" />
                {isSignedIn && <AccountMenu paths={paths} />}
                {isSignedIn === false && <Link href="/sign-in" className={styles.signIn}>{t('signIn')}</Link>}
              </div>
              <NavigationMenu listHref={listHref} action={action} guest={isSignedIn === false} />
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

function StitchFooter() {
  const t = useTranslations();
  const navigation = useTranslations('navigation');
  const path = usePathname();
  const { resolvedTheme } = useTheme();
  const verification = path === '/verification';

  return (
    <footer className={styles.footer}>
      <div className={styles.doorway}>
        <Image src={'/images/open-house/' + (resolvedTheme === 'dark' ? 'night' : 'day') + '.webp'}
          width={1914} height={822} alt="" />
        <div className={styles.invitation}>
          <h2>{t('navigation.openHouse')}</h2>
          <Link href="/properties">{t('public.exploreProperties')} <ArrowRight size={19} aria-hidden /></Link>
        </div>
      </div>
      <div className={styles.footerInner}>
        <div className={styles.footerTop}>
          <div className={styles.intro}>
            <p>{t('navigation.findRentAndManagePropertyAcrossNigeriaWithPropatibox')}</p>
            <Link href={verification ? '/about-us' : '/verification'}>
              {t(verification ? 'navigation.whyWeBuiltPropatibox' : 'navigation.howVerificationWorks')}
              <ArrowUpRight size={16} aria-hidden />
            </Link>
            <div className={styles.preferences}>
              <LocaleSwitcher id="footer-language" />
              <ThemeButton />
            </div>
          </div>
          {directory.map(group => (
            <nav key={group.title} aria-label={navigation(group.title)}>
              <h2>{navigation(group.title)}</h2>
              {group.links.map(({ label, href }) => (
                <Link href={href} key={href} prefetch={false} aria-current={path === href ? 'page' : undefined}>
                  {navigation(label)}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <Link href="/" className={styles.signature} aria-label={t('navigation.propatiboxHome')}>
          <svg viewBox="0 0 1000 215" aria-hidden="true">
            <text x="-8" y="164" textLength="1012" lengthAdjust="spacingAndGlyphs" fill="currentColor">PropatiBox</text>
          </svg>
        </Link>
        <div className={styles.legal}>
          <p>© {new Date().getFullYear()} PropatiBox Technologies Ltd. {t('about.rights')}</p>
          <nav aria-label={t('navigation.legal')}>
            <Link href="/privacy-policy">{t('navigation.privacyPolicy')}</Link>
            <Link href="/terms-of-agreement">{t('navigation.termsOfAgreement')}</Link>
            <Link href="/cookies">{t('navigation.cookies')}</Link>
            <Link href="/contact-us">{t('navigation.contactUs')}</Link>
          </nav>
          <a href="#main-content" aria-label={t('navigation.backToTop')} className={styles.toTop}>
            <ArrowUp size={19} aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <PublicNavigation>
      <div className="app-layout theme-landing relative flex min-h-screen flex-col bg-background text-foreground">
        <StitchHeader />
        <div className="flex-1 bg-background">{children}</div>
        <StitchFooter />
      </div>
    </PublicNavigation>
  );
}
