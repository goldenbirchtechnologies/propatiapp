'use client';

import { useTranslations } from 'next-intl';
import * as React from 'react';
import { AlertCircle, Check, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { TENANT_SECTIONS } from '@/lib/tenant-profile/completion';
import { sectionInfo } from '../profileSections';
import styles from '../profile.module.css';

/* ------------------------------------------------------------------ */
/* Field                                                               */
/* ------------------------------------------------------------------ */

/**
 * Label + control + hint/error. Every section uses this so a validation
 * message always lands in the same place under the same control.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-zinc-700 dark:text-zinc-300">
        {label}
        {required && <span className="ml-0.5 text-destructive" aria-hidden>*</span>}
      </Label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="flex items-start gap-1 text-xs text-destructive" role="alert">
          <AlertCircle className="mt-px h-3 w-3 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      ) : null}
    </div>
  );
}

/** A plain text input wired to a `{ value, onChange }` pair. */
export function TextField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  hint,
  error,
  required,
  className,
  autoComplete,
  inputMode,
  maxLength,
  min,
  max,
  step,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error} required={required} className={className}>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        min={min}
        max={max}
        step={step}
        aria-invalid={error ? true : undefined}
        aria-required={required}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** Multi-line variant for free text (other income, reasons, notes). */
export function TextAreaField({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
  error,
  rows = 3,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  rows?: number;
  className?: string;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error} className={className}>
      <Textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/* ------------------------------------------------------------------ */
/* Section panel                                                       */
/* ------------------------------------------------------------------ */

export function SectionPanel({
  index,
  title,
  description,
  children,
  footer,
}: {
  index: number;
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const Icon = sectionInfo[TENANT_SECTIONS[index - 1]].icon;
  return (
    <section aria-labelledby={`section-${index}-title`} className={styles.panel}>
      <header className={styles.panelHeading}>
        <span className={styles.icon}><Icon size={21} aria-hidden /></span>
        <div>
          <h2 id={`section-${index}-title`}>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      <div className={styles.panelBody}>{children}</div>
      {footer}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Save bar                                                            */
/* ------------------------------------------------------------------ */

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export function SaveBar({
  state,
  onSave,
  error,
  labels = { idle: 'Save changes', saved: 'Saved' },
}: {
  state: SaveState;
  onSave: () => void;
  error?: string;
  labels?: { idle: string; saved: string };
}) {
  const copyText = useTranslations();

  const saving = state === 'saving';

  return (
    <div className={styles.saveBar}>
      <p aria-live="polite">
        {state === 'saving' && (
          <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {copyText('common.saving')}
          </span>
        )}
        {state === 'saved' && (
          <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" aria-hidden /> {labels.saved}
          </span>
        )}
        {state === 'error' && (
          <span className="flex items-center gap-1.5 text-destructive">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden /> {error || copyText('operations.couldNotSave')}
          </span>
        )}
        {state === 'dirty' && <span className="text-zinc-500 dark:text-zinc-400">Unsaved changes</span>}
      </p>

      <Button type="button" className={styles.primary} onClick={onSave} disabled={saving}>
        <Save size={16} aria-hidden />
        {labels.idle}
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Repeatable rows                                                     */
/* ------------------------------------------------------------------ */

export function EmptyRows({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500 dark:border-white/10 dark:text-zinc-400">
      {children}
    </div>
  );
}

export function AddRowButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  );
}

export function RemoveRowButton({ onClick, label }: { onClick: () => void; label: string }) {
  const copyText = useTranslations();

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className="text-zinc-500 hover:text-destructive"
      aria-label={label}
    >
      {copyText('common.remove')}
    </Button>
  );
}
