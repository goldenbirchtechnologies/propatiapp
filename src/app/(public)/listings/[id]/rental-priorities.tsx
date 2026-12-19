'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, X } from 'lucide-react';
import styles from './rental-detail.module.css';

const groups = [
  { title: 'rentalDetail.unit', choices: ['furnished', 'cooling', 'laundry', 'internet'] },
  { title: 'common.utilities', choices: ['backup', 'water'] },
  { title: 'common.amenities', choices: ['security', 'parking', 'pool', 'gym'] },
] as const;
const labels = {
  furnished: 'common.furnished',
  cooling: 'rentalDetail.cooling',
  laundry: 'shortlet.laundry',
  internet: 'rentalDetail.internet',
  backup: 'rentalDetail.backup',
  water: 'rentalDetail.water',
  security: 'common.security',
  parking: 'common.parking',
  pool: 'rentalDetail.pool',
  gym: 'rentalDetail.gym',
} as const;
const storageKey = 'propatibox:rental-priorities';

export function RentalPriorities({
  amenities,
  furnished,
  parkingSpaces,
}: {
  amenities?: string[];
  furnished?: boolean;
  parkingSpaces?: number;
}) {
  const t = useTranslations();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (Array.isArray(saved)) {
        setSelected(Object.keys(labels).filter((key) => saved.includes(key)));
        setStep(saved.length ? groups.length : -1);
      }
    } catch {
      /* Preferences remain usable for this page. */
    }
  }, []);

  function finish(keys: string[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(keys));
    } catch {
      /* Browser storage is optional. */
    }
    setStep(keys.length ? groups.length : -1);
  }

  if (step < 0) return null;
  const features = Array.isArray(amenities)
    ? amenities.map((item) => String(item).replaceAll('_', ' ').trim())
    : [];
  const listed = (pattern: RegExp) => features.some((feature) => pattern.test(feature));
  const matches: Record<string, boolean> = {
    furnished: !!furnished,
    parking: !!parkingSpaces || listed(/^(car )?parking( spaces?)?$/i),
    cooling: listed(/^(ac|air conditioning|air conditioner)$/i),
    laundry: listed(/^(laundry|washing machine)$/i),
    internet: listed(/^(internet|wi-?fi|fibre)$/i),
    backup: listed(/^(generator|inverter|generator \/ inverter|backup power)$/i),
    water: listed(/^(water|borehole|water supply)$/i),
    security: listed(/^(24\/7 )?security$/i),
    pool: listed(/^(swimming )?pool$/i),
    gym: listed(/^gym$/i),
  };
  const group = groups[step];
  const found = selected.filter((key) => matches[key]);
  return (
    <section className={styles.questions}>
      <button
        type="button"
        className={styles.close}
        aria-label={t('common.close')}
        onClick={() => finish([])}
      >
        <X size={18} />
      </button>
      <h3>{t('rentalDetail.matters')}</h3>
      {group ? (
        <>
          <p>{t('rentalDetail.priorities')}</p>
          <p>
            <strong>{t(group.title)}</strong> · {step + 1} / {groups.length}
          </p>
          <div>
            {group.choices.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={selected.includes(key)}
                onClick={() =>
                  setSelected((current) =>
                    current.includes(key) ? current.filter((v) => v !== key) : [...current, key],
                  )
                }
              >
                {t(labels[key])}
              </button>
            ))}
          </div>
          <footer>
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)}>
                {t('common.back')}
              </button>
            )}
            <button
              type="button"
              onClick={() => (step === groups.length - 1 ? finish(selected) : setStep(step + 1))}
            >
              {t(step === groups.length - 1 ? 'workspace.done' : 'common.next')}
            </button>
          </footer>
        </>
      ) : (
        <>
          <p>{t('rentalDetail.matches', { found: found.length, total: selected.length })}</p>
          <div>
            {found.map((key) => (
              <span key={key}>
                <Check size={15} />
                {t(labels[key as keyof typeof labels])}
              </span>
            ))}
          </div>
          <footer>
            <button type="button" onClick={() => setStep(0)}>
              {t('common.edit')}
            </button>
          </footer>
        </>
      )}
    </section>
  );
}
