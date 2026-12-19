"use client";

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { LocaleSwitcher } from '@/components/features/localization/locale-switcher';
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from 'react';
import type { accountDestinations } from '@/lib/portal-context';
import { usePathname } from "next/navigation";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { useClerk, useUser } from "@clerk/nextjs";
import { usePublicSession } from "@/hooks/usePublicSession";
import {
  ChevronDown,
  Heart,
  Handshake,
  Menu,
  Moon,
  MoveUpRight,
  Settings2,
  MessageSquare,
  Plus,
  ArrowUp,
  BadgeCheck,
  BookOpen,
  Building2,
  Calculator,
  Info,
  KeyRound,
  LandPlot,
  LogOut,
  Scale,
  UsersRound,
  Sun,
  UserRound,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import PropatiBoxLogo from "@/components/brand/PropatiBoxLogo";
import { PORTALS, getPortalForPath } from "@/lib/portal-registry";
import styles from "./stitch-layout.module.css";

const discoveryLinks = [
  { href: PORTALS.homes.entryPath, label: "Buy", icon: Building2 },
  { href: PORTALS.rentals.entryPath, label: "Rent", icon: KeyRound },
  { href: PORTALS.shortlets.entryPath, label: "Short-let", icon: BookOpen },
  { href: "/properties/commercial", label: "Commercial", icon: Building2 },
  { href: "/properties/land", label: "Land", icon: LandPlot },
];

const navigationLinks = [...discoveryLinks, { href: "/find-agent", label: "Find an agent", icon: UsersRound }];

const footerGroups = [
  {
    title: "Discover",
    links: [
      ["All properties", "/properties"],
      ...discoveryLinks.map(({ label, href }) => [label, href]),
    ],
  },
  {
    title: "Tools & trust",
    links: [
      ["Compare", "/compare"],
      ["Mortgage calculators", "/mortgage-calculator"],
      ["Find an agent", "/find-agent"],
      ["Verification", "/verification"],
      ["Pricing", "/pricing"],
      ["How it works", "/how-it-works"],
    ],
  },
  {
    title: "Company",
    links: [
      ["About", "/about-us"],
      ["Partner with us", PORTALS.partners.entryPath],
      ["Press", "/press"],
      ["Contact us", "/contact-us"],
      ["Careers", "/careers"],
      ["Digital agreements", "/agreements"],
    ],
  },
];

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

function isActive(pathname: string, href: string) {
  if (href === PORTALS.homes.entryPath && pathname === '/properties/buy') return true;
  if (href === PORTALS.rentals.entryPath && pathname === '/properties/rent') return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

const resources = [
  { href: PORTALS.partners.entryPath, label: "Partner with us", icon: Handshake },
  { href: "/pricing", label: "Pricing", icon: Calculator },
  { href: "/verification", label: "Property verification", icon: BadgeCheck },
  { href: "/how-it-works", label: "How it works", icon: BookOpen },
  { href: "/compare", label: "Compare properties", icon: Scale },
  { href: "/mortgage-calculator", label: "Mortgage calculators", icon: Calculator },
  { href: "/about-us", label: "About PropatiBox", icon: Info },
];

function Brand() {
  return (
    <PropatiBoxLogo
      size="md"
      className={styles.brand}
      textClassName={styles.wordmark}
    />
  );
}

function ThemeButton({ compact = false }: { compact?: boolean }) {
  const copyText = useTranslations();
  const { resolvedTheme, toggleTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const Icon = dark ? Sun : Moon;
  const label = dark ? copyText('navigation.lightMode') : copyText('navigation.darkMode');
  if (compact) {
    return (
      <Dropdown.Item onSelect={toggleTheme} className={styles.menuItem}>
        <Icon size={18} aria-hidden />{dark ? copyText('navigation.lightMode') : copyText('navigation.darkMode')}
      </Dropdown.Item>
    );
  }
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={styles.theme}
    >
      <Icon size={18} aria-hidden />
    </button>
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

function NavigationMenu({ size, listHref = "/sign-up?role=landlord" }: { listHref?: string; size: "mobile" | "compact" | "wide" }) {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const pathname = usePathname();
  const mobile = size === "mobile";
  const { isSignedIn } = usePublicSession();
  const links = size === "wide" ? resources : [...navigationLinks.slice(mobile ? 0 : 3), ...resources];
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        className={mobile ? styles.mobileMenu : styles.more}
        data-size={size}
        aria-label={mobile ? copyText('navigation.openNavigationMenu') : undefined}
        data-active={links.some(({ href }) => isActive(pathname, href))}
      >
        {mobile ? <Menu size={22} aria-hidden /> : (
          <>{size === "wide" ? copyText('navigation.resources') : copyText('navigation.more')} <ChevronDown size={15} aria-hidden /></>
        )}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={10} collisionPadding={12} className={styles.menu}>
          {links.map(({ href, label, icon: Icon }) => (
            <Dropdown.Item asChild key={href}>
              <Link href={href} className={styles.menuItem} aria-current={isActive(pathname, href) ? "page" : undefined}>
                <Icon size={17} aria-hidden />{localLabel(label)}
              </Link>
            </Dropdown.Item>
          ))}
          {isSignedIn === false && <>
            <Dropdown.Separator className={styles.divider} />
            {mobile && (
              <Dropdown.Item asChild>
                <Link href="/sign-in" className={styles.menuItem}>{copyText('navigation.signIn')}</Link>
              </Dropdown.Item>
            )}
            <Dropdown.Item asChild>
              <Link href="/sign-up" className={styles.menuItem}>{copyText('navigation.getStarted')}</Link>
            </Dropdown.Item>
          </>}
          {mobile && (
            <>
              <Dropdown.Separator className={styles.divider} />
              <Dropdown.Item asChild><Link href={listHref} className={styles.menuItem}>{copyText('navigation.listProperty')}</Link></Dropdown.Item>
              <ThemeButton compact />
            </>
          )}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

export function StitchHeader() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const pathname = usePathname();
  const { userId, isSignedIn } = usePublicSession();
  const paths = useAccountDestinations(userId);
  const showDashboard = !!userId && !paths?.create;
  const listHref = userId ? paths?.create ?? paths?.dashboard ?? '/dashboard' : '/sign-up?role=landlord';

  if (pathname === PORTALS.shortlets.entryPath) {
    return (
      <header className={`${styles.header} ${styles.stayHeader}`}>
        <div className={styles.stayBar}>
          <Brand />
          <nav aria-label={copyText('navigation.propertyDiscovery')}>
            {[
              [PORTALS.shortlets.entryPath, 'beach_with_umbrella', copyText('navigation.shortlets')],
              [PORTALS.rentals.entryPath, 'key', copyText('navigation.rent')],
              [PORTALS.homes.entryPath, 'house_with_garden', copyText('navigation.buy')],
            ].map(([href, art, label]) => (
              <Link key={href} href={href} aria-current={href === pathname ? 'page' : undefined}>
                <Image src={`/images/shortlets/${art}_3d.png`} alt="" width={39} height={39} priority />
                {label}
              </Link>
            ))}
          </nav>
          <div className={styles.actions}>
            <Link href={listHref}>{copyText(showDashboard ? 'navigation.dashboard' : 'navigation.listProperty')}</Link>
            <LocaleSwitcher id="stay-language" />
            {isSignedIn && <AccountMenu paths={paths} />}
            <NavigationMenu size="mobile" listHref={listHref} />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className={styles.header} data-marketplace={getPortalForPath(pathname)?.kind === 'marketplace'}>
      <div className={styles.bar}>
        <Brand />
        <nav aria-label={copyText('navigation.propertyDiscovery')} className={styles.nav}>
          {navigationLinks.map(({ href, label }) => (
            <Link href={href} key={href} aria-current={isActive(pathname, href) ? "page" : undefined}>
              {href === "/find-agent" && <UsersRound size={17} aria-hidden />}
              {localLabel(label)}
            </Link>
          ))}
          <NavigationMenu size="wide" />
          <NavigationMenu size="compact" />
        </nav>
        <div className={styles.actions}>
          <LocaleSwitcher />
          <ThemeButton />
          {isSignedIn === false && (
            <Link href="/sign-in" className={styles.signIn}>{copyText('navigation.signIn')}</Link>
          )}
          <Link href={listHref} className={styles.list}>
            {showDashboard ? <MoveUpRight size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
            {copyText(showDashboard ? 'navigation.dashboard' : 'navigation.listProperty')}
          </Link>
          {isSignedIn && <AccountMenu paths={paths} />}
          <NavigationMenu size="mobile" listHref={listHref} />
        </div>
      </div>
    </header>
  );
}

export function StitchFooter() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const pathname = usePathname();
  const verification = pathname === "/verification";
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerTop}>
          <div className={styles.intro}>
            <Brand />
            <p>{copyText('navigation.findRentAndManagePropertyAcrossNigeriaWithPropatibox')}</p>
            <Link className={styles.feature} href={verification ? "/about-us" : "/verification"}>
              {verification ? copyText('navigation.whyWeBuiltPropatibox') : copyText('navigation.howVerificationWorks')}
              <MoveUpRight size={15} aria-hidden />
            </Link>
          </div>
          {footerGroups.map(({ title, links }) => (
            <nav key={title} aria-label={localLabel(title)}>
              <h2>{localLabel(title)}</h2>
              <ul>
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} aria-current={pathname === href ? "page" : undefined}>{localLabel(label)}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className={styles.legal}>
          <p>© {new Date().getFullYear()} PropatiBox Technologies Ltd. {copyText('about.rights')}</p>
          <nav aria-label={copyText('navigation.legal')}>
            <Link href="/privacy-policy">{copyText('navigation.privacyPolicy')}</Link>
            <Link href="/terms-of-agreement">{copyText('navigation.termsOfAgreement')}</Link>
            <Link href="/cookies">{copyText('navigation.cookies')}</Link>
            <Link href="/contact-us">{copyText('navigation.contactUs')}</Link>
          </nav>
          <a href="#main-content" aria-label={copyText('navigation.backToTop')} className={styles.toTop}>
            <ArrowUp size={17} aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  );
}
