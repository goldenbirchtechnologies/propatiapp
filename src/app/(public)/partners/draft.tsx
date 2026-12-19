'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { type Industry, requestSchema, validGoal } from '@/lib/partners';

const fields = z.object({
  goal: z.string(), location: z.string(), name: z.string(),
  email: z.string(), company: z.string(), message: z.string(),
});
const draftSchema = fields.extend({ submissionId: z.string().uuid(), step: z.union([z.literal(1), z.literal(2), z.literal(3)]) });
export type Draft = z.infer<typeof draftSchema>;
export const blank: Draft = { step: 1, submissionId: '', goal: '', location: '', name: '', email: '', company: '', message: '' };

function read(industry: Industry): Draft | null {
  try {
    const result = draftSchema.safeParse(JSON.parse(sessionStorage.getItem('partners:' + industry) ?? 'null'));
    if (!result.success) return null;
    const { step, ...draft } = result.data;
    if (step > 1 && (!validGoal(industry, draft.goal) || draft.location.trim().length < 2)) return null;
    if (step === 3 && !requestSchema.safeParse({ ...draft, industry }).success) return null;
    return result.data;
  } catch {
    return null;
  }
}

export function storeDraft(industry: Industry, draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem('partners:' + industry, JSON.stringify(draft));
    else sessionStorage.removeItem('partners:' + industry);
    return true;
  } catch {
    return false;
  }
}

export function usePartnerDraft(industry: Industry) {
  const [draft, setDraft] = useState(blank);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const existing = read(industry);
    setDraft(existing ?? { ...blank, submissionId: crypto.randomUUID() });
    setSaved(!!existing);
  }, [industry]);

  function update(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    setDraft(next);
    setSaved(storeDraft(industry, next));
  }
  function clear() {
    storeDraft(industry, null);
    setDraft({ ...blank, submissionId: crypto.randomUUID() });
    setSaved(false);
  }
  return { draft, update, saved, clear };
}

export function StartLabel({ industry }: { industry: Industry }) {
  const t = useTranslations();
  const [resume, setResume] = useState(false);
  useEffect(() => { setResume(!!read(industry)); }, [industry]);
  return t(resume ? 'partners.resume' : 'navigation.getStarted');
}
