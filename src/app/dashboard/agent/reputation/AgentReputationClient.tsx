'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import { Star, ArrowRight, MessageSquareText } from 'lucide-react';
import { AgentPageHeader, Blank } from '../_lib/operations';
import { account as ui, Records } from '../_lib/account';
import { cn } from '@/lib/utils';

type Review = {
  id: string;
  rating: number;
  comment: string;
  author: string;
  date: string;
};

const scores = [5, 4, 3, 2, 1];

function Stars({ value }: { value: number }) {
  return (
    <div className="flex gap-1" role="img" aria-label={value + ' out of 5 stars'}>
      {[1, 2, 3, 4, 5].map((score) => (
        <Star
          key={score}
          aria-hidden
          size={17}
          className={score <= Math.round(value) ? 'text-[#e3a240] fill-current' : 'text-[var(--quiet)]'}
        />
      ))}
    </div>
  );
}

export default function AgentReputationClient({ initialReviews }: { initialReviews: Review[] }) {
  const copyText = useTranslations();
  const regionTag = useLocale() + '-NG';

  const [order, setOrder] = useState('newest');
  const count = initialReviews.length;
  const average = count
    ? (initialReviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1)
    : null;
  const reviews =
    order === 'newest'
      ? initialReviews
      : [...initialReviews].sort((a, b) =>
          order === 'highest' ? b.rating - a.rating : a.rating - b.rating,
        );
  return (
    <div className={ui.page}>
      <AgentPageHeader
        title={copyText('navigation.reputationAndReviews')}
        description="See how clients rate their experience working with you."
        actions={
          <Link className={ui.secondary} href="/dashboard/agent/profile">
            {copyText('navigation.viewProfile')} <ArrowRight />
          </Link>
        }
      />
      <div className={ui.reviews}>
        <div>
          <section className={cn(ui.panel, ui.rating)} aria-label="Rating summary">
            <div className="space-y-3">
              <h2 className="font-semibold">Average rating</h2>
              <div className="flex flex-wrap items-center gap-4">
                <span className="text-4xl font-semibold tracking-tight">
                  {average ?? '—'}
                  <span className="text-lg font-medium text-[var(--quiet)]"> / 5</span>
                </span>
                <Stars value={Number(average)} />
              </div>
              <p className={ui.muted}>
                {count === 100 ? 'Latest ' : ''}
                {count} verified review{count === 1 ? '' : 's'}
              </p>
            </div>
            <div className={ui.distribution}>
              {scores.map((score) => {
                const n = initialReviews.filter((review) => review.rating === score).length;
                return (
                  <div
                    key={score}
                    role="img"
                    aria-label={`${score} star${score === 1 ? '' : 's'}, ${n} review${n === 1 ? '' : 's'}`}
                  >
                    {score}
                    <Star aria-hidden size={14} className="fill-[#e3a240] text-[#e3a240]" />
                    <span>
                      <i style={{ width: (count ? (n / count) * 100 : 0) + '%' }} />
                    </span>
                    <small>{n}</small>
                  </div>
                );
              })}
            </div>
          </section>
          <Records
            title="Client reviews"
            action={
              count > 1 && (
                <select
                  className="h-10 border pl-3"
                  aria-label="Sort reviews"
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                >
                  <option value="newest">{copyText('common.newestFirst')}</option>
                  <option value="highest">Highest rated</option>
                  <option value="lowest">Lowest rated</option>
                </select>
              )
            }
          >
            {count === 0 ? (
              <Blank
                icon={MessageSquareText}
                title="No reviews yet"
                action={
                  <Link href="/dashboard/agent/deals" className={ui.primary}>
                    View deals <ArrowRight />
                  </Link>
                }
              >
                Verified client feedback will appear here after you complete a deal.
              </Blank>
            ) : (
              reviews.map((review) => (
                <article key={review.id} className={ui.step}>
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--tint)] text-[var(--action)] font-semibold"
                    aria-hidden
                  >
                    {review.author.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="flex-1 space-y-2">
                    <div className="flex justify-between items-center gap-2 flex-wrap">
                      <h3 className="font-semibold">{review.author}</h3>
                      <time className={ui.muted} dateTime={review.date}>
                        {new Date(review.date).toLocaleDateString(regionTag, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </time>
                    </div>
                    <Stars value={review.rating} />
                    <p className="whitespace-pre-wrap">{review.comment}</p>
                  </div>
                </article>
              ))
            )}
          </Records>
        </div>
      </div>
    </div>
  );
}
