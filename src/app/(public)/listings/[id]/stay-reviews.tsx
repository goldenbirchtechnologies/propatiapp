'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import * as Dialog from '@radix-ui/react-dialog';
import {
  BadgeCheck,
  CircleCheck,
  KeyRound,
  Map,
  MessageCircle,
  SprayCan,
  Star,
  Tag,
  X,
} from 'lucide-react';
import {
  reviewCategories,
  reviewLength,
  type GuestReview,
  type StayReviews,
} from '@/lib/stay-reviews';
import styles from './stay-reviews.module.css';

const icons = {
  cleanliness: SprayCan,
  accuracy: CircleCheck,
  checkIn: KeyRound,
  communication: MessageCircle,
  location: Map,
  value: Tag,
};
const stars = [1, 2, 3, 4, 5];
const endpoint = (id: string) => '/api/listings/' + encodeURIComponent(id) + '/reviews';

export function useStayReviews(listingId: string) {
  const [data, setData] = useState<StayReviews>();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<'thanks' | 'duplicate' | 'policy'>();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetch(endpoint(listingId) + '?page=' + page, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result: StayReviews = await response.json();
        if (controller.signal.aborted) return;
        setData((previous) => {
          if (!previous || page === 1) return result;
          const ids = new Set(previous.reviews.map((review) => review.id));
          return {
            ...result,
            reviews: [
              ...previous.reviews,
              ...result.reviews.filter((review) => !ids.has(review.id)),
            ],
          };
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [listingId, page, revision]);

  return {
    data,
    loading,
    error,
    notice,
    listingId,
    more: () => setPage((value) => value + 1),
    retry: () => setRevision((value) => value + 1),
    refresh: (message: 'thanks' | 'duplicate' | 'policy') => {
      setNotice(message);
      setData(undefined);
      setPage(1);
      setRevision((value) => value + 1);
    },
  };
}

export function ReviewScore({ data }: { data: StayReviews }) {
  const t = useTranslations('stayReviews');
  const locale = useLocale();
  return (
    <span className={styles.score}>
      <Star aria-hidden fill="currentColor" />
      {data.average?.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      <span aria-hidden>·</span>
      <span>{t('count', { count: data.count })}</span>
    </span>
  );
}

function ReviewBreakdown({ data }: { data: StayReviews }) {
  const t = useTranslations('stayReviews');
  const locale = useLocale();
  return (
    <div className={styles.breakdown}>
      <div className={styles.histogram}>
        <strong>{t('overall')}</strong>
        {[5, 4, 3, 2, 1].map((star) => (
          <div key={star}>
            {star}
            <meter
              min={0}
              max={data.count}
              value={data.distribution[star - 1]}
              aria-label={t('outOf', { score: star })}
              aria-valuetext={t('count', { count: data.distribution[star - 1] })}
            />
          </div>
        ))}
      </div>
      {reviewCategories.map((category) => {
        const Icon = icons[category];
        const value = data.categories[category];
        return (
          <div className={styles.category} key={category}>
            <strong>{t(category)}</strong>
            <span>
              {value == null
                ? '—'
                : value.toLocaleString(locale, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
            </span>
            <Icon aria-hidden strokeWidth={1.65} />
          </div>
        );
      })}
    </div>
  );
}

function ReviewItem({ review }: { review: GuestReview }) {
  const t = useTranslations();
  const locale = useLocale();
  const [expanded, setExpanded] = useState(false);
  const name = review.firstName || t('common.guest');
  const long = review.comment.length > 220;
  return (
    <article className={styles.review}>
      <div className={styles.person}>
        <span aria-hidden>{name[0].toLocaleUpperCase(locale)}</span>
        <div>
          <strong>{name}</strong>
          <small>
            <BadgeCheck size={15} aria-hidden />
            {t('stayReviews.verified')}
          </small>
        </div>
      </div>
      <div className={styles.meta}>
        <span role="img" aria-label={t('stayReviews.outOf', { score: review.rating })}>
          {stars.map((star) => (
            <Star
              key={star}
              size={13}
              aria-hidden
              fill="currentColor"
              data-filled={star <= review.rating}
            />
          ))}
        </span>
        <time dateTime={review.createdAt}>
          {new Date(review.createdAt).toLocaleDateString(locale + '-NG', {
            month: 'long',
            year: 'numeric',
            timeZone: 'Africa/Lagos',
          })}
        </time>
        <span>· {t('common.nightsCount', { count: review.nights })}</span>
      </div>
      <p>{long && !expanded ? review.comment.slice(0, 220).trimEnd() + '…' : review.comment}</p>
      {long && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {t(expanded ? 'discovery.showLess' : 'discovery.showMore')}
        </button>
      )}
    </article>
  );
}

function StarField({
  name,
  label,
  required = false,
}: {
  name: string;
  label: string;
  required?: boolean;
}) {
  const t = useTranslations('stayReviews');
  return (
    <fieldset className={styles.stars}>
      <legend>{label}</legend>
      <div>
        {stars.map((star) => (
          <label key={star}>
            <input
              type="radio"
              name={name}
              value={star}
              required={required}
              aria-label={t('outOf', { score: star })}
            />
            <Star aria-hidden strokeWidth={1.6} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type ReviewState = ReturnType<typeof useStayReviews>;

function ReviewForm({
  stays,
  listingId,
  refresh,
}: {
  stays: StayReviews['eligibleStays'];
  listingId: string;
  refresh: ReviewState['refresh'];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const date = (value: string) =>
    new Date(value).toLocaleDateString(locale + '-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const form = new FormData(event.currentTarget);
    setFailed(false);
    setSubmitting(true);
    try {
      const response = await fetch(endpoint(listingId), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: form.get('bookingId'),
          rating: Number(form.get('rating')),
          comment: form.get('comment'),
          ...Object.fromEntries(
            reviewCategories
              .filter((key) => form.has(key))
              .map((key) => [key, Number(form.get(key))])
          ),
        }),
      });
      const result = await response.json();
      if (!response.ok && result.error !== 'ALREADY_REVIEWED' && result.error !== 'STAY_REQUIRED')
        throw new Error();
      setOpen(false);
      refresh(
        response.ok ? 'thanks' : result.error === 'ALREADY_REVIEWED' ? 'duplicate' : 'policy'
      );
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (submitting) return;
        setFailed(false);
        setOpen(next);
      }}
    >
      <Dialog.Trigger className={styles.write}>{t('stayReviews.write')}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={`listing-detail-page ${styles.dialog}`}>
          <Dialog.Close
            className={styles.close}
            aria-label={t('common.close')}
            disabled={submitting}
          >
            <X size={21} />
          </Dialog.Close>
          <Dialog.Title>{t('stayReviews.write')}</Dialog.Title>
          <Dialog.Description>{t('stayReviews.privacy')}</Dialog.Description>
          <form onSubmit={publish}>
            <fieldset disabled={submitting}>
              <label>
                {t('stayReviews.stay')}
                <select name="bookingId" required>
                  {stays.map((stay) => (
                    <option value={stay.id} key={stay.id}>
                      {date(stay.checkIn)} – {date(stay.checkOut)}
                    </option>
                  ))}
                </select>
              </label>
              <StarField name="rating" label={t('stayReviews.overall')} required />
              <label>
                {t('stayReviews.experience')}
                <textarea
                  required
                  name="comment"
                  maxLength={reviewLength}
                  rows={4}
                  onChange={({ currentTarget }) =>
                    currentTarget.setCustomValidity(
                      currentTarget.value.trim() ? '' : t('stayReviews.experience')
                    )
                  }
                />
              </label>
              <details>
                <summary>{t('stayReviews.optional')}</summary>
                {reviewCategories.map((key) => (
                  <StarField name={key} label={t(`stayReviews.${key}`)} key={key} />
                ))}
              </details>
            </fieldset>
            {failed && <p role="alert">{t('stayReviews.failed')}</p>}
            <button className={styles.write} type="submit" disabled={submitting}>
              {t(submitting ? 'common.submitting' : 'stayReviews.publish')}
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function GuestReviews({ state, onSignIn }: { state: ReviewState; onSignIn?: () => void }) {
  const t = useTranslations();
  const { data, loading, error, notice, listingId, refresh } = state;
  return (
    <section id="guest-reviews" className={styles.section} aria-labelledby="reviews-title">
      <div className={styles.header}>
        <h2 id="reviews-title">
          {data?.count ? <ReviewScore data={data} /> : t('stayReviews.title')}
        </h2>
        {!!data?.eligibleStays.length && (
          <ReviewForm stays={data.eligibleStays} listingId={listingId} refresh={refresh} />
        )}
      </div>
      {notice && (
        <p role="status" className={styles.notice}>
          {t(`stayReviews.${notice}`)}
        </p>
      )}
      {data && (
        <>
          {data.count > 0 ? (
            <>
              <ReviewBreakdown data={data} />
              <div className={styles.comments}>
                {data.reviews.map((review) => (
                  <ReviewItem key={review.id} review={review} />
                ))}
              </div>
            </>
          ) : (
            <p className={styles.empty}>{t('stayReviews.empty')}</p>
          )}
          <div className={styles.footer}>
            {!loading && !error && data.reviews.length < data.count && (
              <button className={styles.more} type="button" onClick={state.more}>
                {t('stayReviews.more')}
              </button>
            )}
            <span>{t('stayReviews.policy')}</span>
            {onSignIn && !data.eligibleStays.length && (
              <button type="button" onClick={onSignIn}>
                {t('navigation.signIn')}
              </button>
            )}
          </div>
        </>
      )}
      {loading && (
        <p className={styles.empty} role="status">
          {t('stayReviews.loading')}
        </p>
      )}
      {error && !loading && (
        <p className={styles.empty} role="alert">
          {t('stayReviews.loadError')}{' '}
          <button type="button" onClick={state.retry}>
            {t('common.retry')}
          </button>
        </p>
      )}
    </section>
  );
}
