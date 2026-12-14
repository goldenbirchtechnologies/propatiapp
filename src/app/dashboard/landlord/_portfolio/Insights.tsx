'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Cover, s } from './Workspace';
import css from './insights.module.css';

export { css };

export function Overview({
  title,
  value,
  hint,
  details,
  children,
}: {
  title: string;
  value: ReactNode;
  hint: ReactNode;
  details: [string, ReactNode][];
  children: ReactNode;
}) {
  return (
    <div className={css.overview}>
      <section className={css.statement}>
        <svg
          className={css.drawing}
          aria-hidden="true"
          viewBox="0 0 310 220"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        >
          <defs>
            <g id="floor">
              <path d="M0 48 135 0l95 35v8L135 9 0 56ZM135 9v29M13 52v29M221 40v30M0 48V37l135-48 95 35v11M135-11V0" />
              {Array.from({ length: 5 }, (_, i) => (
                <path
                  key={i}
                  transform={`translate(${25 + i * 21} ${47 - i * 7.45})`}
                  d="M0 0v29m5-30v29M0-8v-10"
                />
              ))}
              {[0, 1, 2].map((i) => (
                <path
                  key={i}
                  transform={`translate(${148 + i * 24} ${14 + i * 8.8})`}
                  d="M0 0v28M6 2v28M0-9v-10"
                />
              ))}
            </g>
          </defs>
          <g transform="translate(67 36) skewY(-3)">
            <path d="M0 37 135-11 230 24M25 28V14l109-39 75 28v13M134-25v14M-56 235V112L0 93M-56 112l-27 9" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <use key={i} href="#floor" y={i * 38} />
            ))}
            {[0, 1, 2].map((i) => (
              <path
                key={i}
                transform={`translate(0 ${i * 32})`}
                d="M-82 145 0 116v9l-82 29M-40 140v23m13-28v23m9-26v23"
              />
            ))}
          </g>
        </svg>
        <div>
          <h2>{title}</h2>
          <strong className={css.big}>{value}</strong>
          <div className={css.hint}>{hint}</div>
        </div>
        <dl>
          {details.map(([key, val]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{val}</dd>
            </div>
          ))}
        </dl>
      </section>
      {children}
    </div>
  );
}

export function Thumbnail({
  category,
  cover,
  name,
}: {
  category: string;
  cover?: string | null;
  name: string;
}) {
  return (
    <span className={css.thumb}>
      <Cover category={category} src={cover} name={name} />
    </span>
  );
}

export function Filters<T extends string>({
  items,
  value,
  onChange,
}: {
  items: [T, string, number][];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className={css.filters}>
      {items.map(([key, title, total]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>
          {title} <span>{total}</span>
        </button>
      ))}
    </div>
  );
}

export function SelectFilter({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (key: string) => void;
  children: ReactNode;
}) {
  return (
    <label className={s.select}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}
