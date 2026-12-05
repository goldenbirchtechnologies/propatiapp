'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useClerk, useUser } from '@clerk/nextjs';
import { ChevronDown, Heart, MoveUpRight, Settings2, ShieldCheck, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHeaderOverlay } from '@/components/layout/header-overlay-context';

const rolePaths: Record<string, { profile: string; messages: string; properties?: string }> = {
  landlord: { profile: '/dashboard/landlord/profile', messages: '/dashboard/landlord/messages', properties: '/dashboard/landlord/properties' },
  tenant: { profile: '/dashboard/tenant/profile', messages: '/dashboard/tenant/messages' },
  agent: { profile: '/dashboard/agent/profile', messages: '/dashboard/agent/messages', properties: '/dashboard/agent/properties' },
  estate_manager: { profile: '/dashboard/estate-manager/profile', messages: '/dashboard/estate-manager/messages', properties: '/dashboard/estate-manager/portfolio' },
  admin: { profile: '/dashboard/admin/profile', messages: '/dashboard/admin/messages' },
};

export default function AccountMenu() {
  const [localOpen, setLocalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { user } = useUser();
  const { signOut } = useClerk();
  const overlay = useHeaderOverlay('profile');
  const open = overlay.ctx ? overlay.isOpen : localOpen;
  const role = typeof user?.publicMetadata?.role === 'string' ? user.publicMetadata.role : 'tenant';
  const paths = rolePaths[role] ?? rolePaths.tenant;
  const firstName = user?.firstName || user?.fullName?.split(' ')[0] || 'Account';
  const onboardingComplete = user?.publicMetadata?.onboardingComplete === true;

  useEffect(() => {
    const pointer = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', pointer); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', pointer); document.removeEventListener('keydown', key); };
  }, []);

  const setOpen = (next: boolean) => {
    if (overlay.ctx) overlay.setOpen(next);
    setLocalOpen(next);
  };
  const close = () => setOpen(false);

  return <div className="relative" ref={menuRef}>
    <button type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)} className="inline-flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-md bg-primary/10 text-primary">{user?.imageUrl ? <img src={user.imageUrl} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-4 w-4" aria-hidden="true" />}</span>
      <span className="hidden max-w-24 truncate lg:block">{firstName}</span>
      <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
    </button>
    {open && <div role="menu" className="absolute right-0 top-[calc(100%+0.65rem)] z-50 w-64 rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-[0_14px_36px_rgba(16,24,40,0.14)]">
      <div className="border-b border-border px-3 pb-3 pt-2"><p className="truncate text-sm font-semibold">{user?.fullName || 'Your account'}</p><p className="truncate text-xs text-muted-foreground">{user?.primaryEmailAddress?.emailAddress}</p></div>
      <div className="py-1">
        <Link role="menuitem" href="/dashboard" onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><MoveUpRight className="h-4 w-4 text-muted-foreground" />Dashboard</Link>
        <Link role="menuitem" href="/saved" onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><Heart className="h-4 w-4 text-muted-foreground" />Saved properties</Link>
        <Link role="menuitem" href={paths.profile} onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><UserRound className="h-4 w-4 text-muted-foreground" />Profile</Link>
        {role === 'agent' && <>
          <Link role="menuitem" href="/dashboard/agent/verifications" onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><ShieldCheck className="h-4 w-4 text-muted-foreground" />Verification</Link>
          <Link role="menuitem" href="/dashboard/agent/reputation" onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><Heart className="h-4 w-4 text-muted-foreground" />Reputation & reviews</Link>
        </>}
        <Link role="menuitem" href={paths.messages} onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><ShieldCheck className="h-4 w-4 text-muted-foreground" />Messages</Link>
        {paths.properties && <Link role="menuitem" href={paths.properties} onClick={close} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-muted"><Settings2 className="h-4 w-4 text-muted-foreground" />My properties</Link>}
      </div>
      <div className="border-t border-border pt-1">{!onboardingComplete && <Link role="menuitem" href={role === 'agent' ? '/dashboard/agent/onboarding' : '/onboarding'} onClick={close} className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"><span>Onboarding</span><span className="h-2 w-2 rounded-full bg-amber-500" aria-label="Onboarding incomplete" /></Link>}<Link role="menuitem" href="/onboarding" onClick={close} className="block rounded-md px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">Switch role</Link><button role="menuitem" type="button" onClick={() => signOut({ redirectUrl: '/' })} className="block w-full rounded-md px-3 py-2.5 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground">Sign out</button></div>
    </div>}
  </div>;
}
