'use client';

import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { Button } from '@/components/ui/button';
import { AlertCircle, Loader2 } from 'lucide-react';

export const ROOT = '/dashboard/estate-manager';
export const inputClass =
  'min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground';

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || body.success === false) {
    throw new Error(
      typeof body?.error === 'string'
        ? body.error
        : 'We could not load this information. Please try again.'
    );
  }
  return body as T;
}

export interface OrganizationDetails {
  id: string;
  name: string;
  ownerId: string;
  address: string | null;
  cacNumber: string | null;
  billingEmail: string | null;
  businessPhone: string | null;
  state: string | null;
  lga: string | null;
  website: string | null;
  description: string | null;
  logoUrl: string | null;
  logoPublicId: string | null;
  verified: boolean;
  verifiedAt: string | null;
  userRole: string;
  canEdit?: boolean;
}

export function useSettingsOrganization() {
  const { organization } = useActiveOrganization();
  const query = useQuery({
    queryKey: ['estate-settings', 'organization', organization?.id],
    enabled: !!organization?.id,
    refetchOnWindowFocus: false,
    queryFn: async () =>
      (await request<{ data: OrganizationDetails }>(`/api/orgs/${organization!.id}?view=settings`))
        .data,
  });
  return { ...query, selected: organization };
}

export function SettingsPage({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="em-settings space-y-5">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">
            Account settings
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </div>
  );
}

export function Section({
  icon,
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  id?: string;
  icon?: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-label={title}
      className="min-w-0 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm sm:p-6"
    >
      <div className={icon ? "em-check-heading" : "mb-6"}>
        {icon}
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

export function Feedback({ message, error = false }: { message: string; error?: boolean }) {
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={`text-sm leading-6 ${error ? 'text-destructive' : 'text-primary'}`}
    >
      {message}
    </p>
  );
}

export function LoadState({
  loading,
  error,
  retry,
}: {
  loading?: boolean;
  error?: Error | null;
  retry?: () => unknown;
}) {
  const copyText = useTranslations();

  if (loading)
    return (
      <div role="status" className="flex items-center gap-3 py-10 text-sm text-muted-foreground">
        <Loader2 aria-hidden className="h-5 w-5 animate-spin" />
        Loading account information…
      </div>
    );
  if (error)
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-card p-6">
        <p className="flex items-center gap-2 font-medium">
          <AlertCircle className="h-5 w-5" />
          This information could not be loaded
        </p>
        <p className="text-sm text-muted-foreground">{error.message}</p>
        {retry && (
          <Button variant="outline" onClick={() => retry()}>
            {copyText('common.tryAgain')}
          </Button>
        )}
      </div>
    );
  return null;
}

const labels: Record<string, string> = {
  not_started: 'Not started',
  action_required: 'Action required',
  in_progress: 'In progress',
  requires_review: 'Pending review',
  pending: 'Pending review',
  verified: 'Verified',
  approved: 'Verified',
  rejected: 'Rejected',
  expired: 'Expired',
  frozen: 'Action required',
  active: 'Active',
  cancelled: 'Cancelled',
  completed: 'Completed',
  blocked: 'Action required',
};
export function Status({ value }: { value: string }) {
  const good = ['verified', 'approved', 'active', 'completed', 'paid'].includes(value);
  const bad = ['rejected', 'expired', 'frozen', 'blocked'].includes(value);
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${good ? 'border-primary/20 bg-primary/10 text-primary' : bad ? 'border-destructive/20 bg-destructive/10 text-destructive' : 'border-border bg-muted text-foreground'}`}
    >
      {labels[value] || value.replace(/_/g, ' ')}
    </span>
  );
}

export function Field({
  label,
  children,
  hint,
  error,
  htmlFor,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string;
  htmlFor: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="mt-2 text-xs leading-5 text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function Fact({ label, value }: { label: string; value?: string | null }) {
  const copyText = useTranslations();

  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-2 break-words text-sm">{value || copyText('common.notProvided')}</dd>
    </div>
  );
}

export function dateLabel(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? 'Not recorded'
    : date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (
        !anchor ||
        anchor.target === '_blank' ||
        anchor.hasAttribute('download') ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (anchor.href === window.location.href) return;
      if (!window.confirm('You have unsaved changes. Leave without saving?')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    // The Navigation API also catches browser Back/Forward when supported.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const navigate = (event: Event) => {
      const nav = event as Event & { navigationType?: string };
      if (
        nav.navigationType === 'traverse' &&
        event.cancelable &&
        !window.confirm('You have unsaved changes. Leave without saving?')
      )
        event.preventDefault();
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    navigation?.addEventListener('navigate', navigate);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
      navigation?.removeEventListener('navigate', navigate);
    };
  }, [dirty]);
}
