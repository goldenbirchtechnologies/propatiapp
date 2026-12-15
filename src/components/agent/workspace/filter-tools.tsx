'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import styles from './agent.module.css';

export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FilterTools({
  query,
  onSearch,
  placeholder,
  count,
  onClear,
  actions,
  children,
}: {
  query: string;
  onSearch: (query: string) => void;
  placeholder: string;
  count: number;
  onClear: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const copyText = useTranslations();

  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={17} aria-hidden />
          <input
            type="search"
            placeholder={placeholder}
            aria-label={placeholder}
            value={query}
            onChange={(e) => onSearch(e.target.value)}
          />
        </label>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => setOpen(!open)}
            aria-expanded={open}
          >
            <SlidersHorizontal size={16} /> {copyText('common.filters')}{count > 0 && ` (${count})`}
          </button>
          {(query || count > 0) && (
            <button type="button" className={styles.jump} onClick={onClear}>
              <X size={14} /> {copyText('common.reset')}
            </button>
          )}
          {actions}
        </div>
      </div>
      {open && <div className={styles.filters}>{children}</div>}
    </>
  );
}
