"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { SignedIn, SignedOut, useAuth, useClerk, useUser } from "@clerk/nextjs";
import {
  ChevronDown,
  Heart,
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
  Repeat2,
  Sun,
  UserRound,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import PropatiBoxLogo from "@/components/brand/PropatiBoxLogo";
import styles from "./stitch-layout.module.css";

const discoveryLinks = [
  { href: "/properties/buy", label: "Buy", icon: Building2 },
  { href: "/properties/rent", label: "Rent", icon: KeyRound },
  { href: "/properties/short-let", label: "Short-let", icon: BookOpen },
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
      ["How it works", "/how-it-works"],
    ],
  },
  {
    title: "Company",
    links: [
      ["About", "/about-us"],
      ["Press", "/press"],
      ["Contact us", "/contact-us"],
      ["Careers", "/careers"],
      ["Digital agreements", "/agreements"],
    ],
  },
];

const rolePaths: Record<
  string,
  { dashboard: string; profile: string; messages: string; properties?: string }
> = {
  landlord: {
    dashboard: "/dashboard/landlord",
    profile: "/dashboard/landlord/profile",
    messages: "/dashboard/landlord/messages",
    properties: "/dashboard/landlord/properties",
  },
  tenant: {
    dashboard: "/dashboard/tenant",
    profile: "/dashboard/tenant/profile",
    messages: "/dashboard/tenant/messages",
  },
  agent: {
    dashboard: "/dashboard/agent",
    profile: "/dashboard/agent/profile",
    messages: "/dashboard/agent/messages",
    properties: "/dashboard/agent/properties",
  },
  estate_manager: {
    dashboard: "/dashboard/estate-manager",
    profile: "/dashboard/estate-manager/profile",
    messages: "/dashboard/estate-manager/messages",
    properties: "/dashboard/estate-manager/portfolio",
  },
  admin: {
    dashboard: "/dashboard/admin",
    profile: "/dashboard/admin/profile",
    messages: "/dashboard/admin/messages",
  },
};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

const resources = [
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
  const { resolvedTheme, toggleTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const Icon = dark ? Sun : Moon;
  const label = `Switch to ${dark ? "light" : "dark"} mode`;
  if (compact) {
    return (
      <Dropdown.Item onSelect={toggleTheme} className={styles.menuItem}>
        <Icon size={18} aria-hidden />{dark ? "Light mode" : "Dark mode"}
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

function AccountMenu() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const role = typeof user?.publicMetadata?.role === "string" ? user.publicMetadata.role : "tenant";
  const paths = rolePaths[role] ?? rolePaths.tenant;
  const firstName = user?.firstName || user?.fullName?.split(" ")[0] || "Account";
  const links = [
    { href: paths.dashboard, label: "Dashboard", icon: MoveUpRight },
    { href: "/saved", label: "Saved properties", icon: Heart },
    { href: paths.profile, label: "Profile", icon: UserRound },
    { href: paths.messages, label: "Messages", icon: MessageSquare },
    { href: paths.properties, label: "My properties", icon: Settings2 },
  ];

  return (
    <Dropdown.Root>
      <Dropdown.Trigger className={styles.account} aria-label={`Account menu for ${firstName}`}>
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
            <strong>{user?.fullName || "Your account"}</strong>
            {user?.primaryEmailAddress?.emailAddress}
          </Dropdown.Label>
          <Dropdown.Separator className={styles.divider} />
          {links.map(({ href, label, icon: Icon }) => href && (
            <Dropdown.Item asChild key={href}>
              <Link href={href} className={styles.menuItem}>
                <Icon size={17} aria-hidden />{label}
              </Link>
            </Dropdown.Item>
          ))}
          <Dropdown.Separator className={styles.divider} />
          <Dropdown.Item asChild>
            <Link href="/onboarding" className={styles.menuItem}>
              <Repeat2 size={17} aria-hidden />Switch role
            </Link>
          </Dropdown.Item>
          <Dropdown.Item className={styles.menuItem} onSelect={() => void signOut({ redirectUrl: "/" })}>
            <LogOut size={17} aria-hidden />Sign out
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function NavigationMenu({ size }: { size: "mobile" | "compact" | "wide" }) {
  const pathname = usePathname();
  const mobile = size === "mobile";
  const links = size === "wide" ? resources : [...navigationLinks.slice(mobile ? 0 : 3), ...resources];
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        className={mobile ? styles.mobileMenu : styles.more}
        data-size={size}
        aria-label={mobile ? "Open navigation menu" : undefined}
        data-active={links.some(({ href }) => isActive(pathname, href))}
      >
        {mobile ? <Menu size={22} aria-hidden /> : (
          <>{size === "wide" ? "Resources" : "More"} <ChevronDown size={15} aria-hidden /></>
        )}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={10} collisionPadding={12} className={styles.menu}>
          {links.map(({ href, label, icon: Icon }) => (
            <Dropdown.Item asChild key={href}>
              <Link href={href} className={styles.menuItem} aria-current={isActive(pathname, href) ? "page" : undefined}>
                <Icon size={17} aria-hidden />{label}
              </Link>
            </Dropdown.Item>
          ))}
          <SignedOut>
            <Dropdown.Separator className={styles.divider} />
            {mobile && (
              <Dropdown.Item asChild>
                <Link href="/sign-in" className={styles.menuItem}>Sign in</Link>
              </Dropdown.Item>
            )}
            <Dropdown.Item asChild>
              <Link href="/sign-up" className={styles.menuItem}>Get started</Link>
            </Dropdown.Item>
          </SignedOut>
          {mobile && (
            <>
              <Dropdown.Separator className={styles.divider} />
              <ThemeButton compact />
            </>
          )}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

export function StitchHeader() {
  const pathname = usePathname();
  const { userId } = useAuth();
  const listHref = userId ? "/dashboard/landlord/properties/new" : "/sign-up?role=landlord";

  return (
    <header className={styles.header} data-marketplace={isActive(pathname, "/properties")}>
      <div className={styles.bar}>
        <Brand />
        <nav aria-label="Property discovery" className={styles.nav}>
          {navigationLinks.map(({ href, label }) => (
            <Link href={href} key={href} aria-current={isActive(pathname, href) ? "page" : undefined}>
              {href === "/find-agent" && <UsersRound size={17} aria-hidden />}
              {label}
            </Link>
          ))}
          <NavigationMenu size="wide" />
          <NavigationMenu size="compact" />
        </nav>
        <div className={styles.actions}>
          <ThemeButton />
          <SignedOut>
            <Link href="/sign-in" className={styles.signIn}>Sign in</Link>
          </SignedOut>
          <Link href={listHref} className={styles.list}>
            <Plus size={17} aria-hidden /> List property
          </Link>
          <SignedIn><AccountMenu /></SignedIn>
          <NavigationMenu size="mobile" />
        </div>
      </div>
    </header>
  );
}

export function StitchFooter() {
  const pathname = usePathname();
  const verification = pathname === "/verification";
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerTop}>
          <div className={styles.intro}>
            <Brand />
            <p>Find, rent and manage property across Nigeria with PropatiBox.</p>
            <Link className={styles.feature} href={verification ? "/about-us" : "/verification"}>
              {verification ? "Why we built PropatiBox" : "How verification works"}
              <MoveUpRight size={15} aria-hidden />
            </Link>
          </div>
          {footerGroups.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className={styles.legal}>
          <p>© {new Date().getFullYear()} PropatiBox Technologies Ltd. All rights reserved.</p>
          <nav aria-label="Legal">
            <Link href="/privacy-policy">Privacy policy</Link>
            <Link href="/terms-of-agreement">Terms of agreement</Link>
            <Link href="/cookies">Cookies</Link>
            <Link href="/contact-us">Contact us</Link>
          </nav>
          <a href="#main-content" aria-label="Back to top" className={styles.toTop}>
            <ArrowUp size={17} aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  );
}
