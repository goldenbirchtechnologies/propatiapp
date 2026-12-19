import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { ArrowUpRight, Bookmark, Plus, Search, Trash2 } from 'lucide-react';
import type { Account, BillingControls } from '@/components/useSubscriptionCenter';
import s from './verification.module.css';

export function SavedSearches({
  searches,
  billing,
}: {
  searches: Account['searches'];
  billing: BillingControls;
}) {
  const { busy, run, lastAction, noticeKind, notice, setNotice } = billing;
  const [invalid, setInvalid] = useState(false);
  const feedback = (lastAction === 'save' || lastAction === 'remove') && notice;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    let url: URL;
    try {
      url = new URL(String(fields.get('url')), location.origin);
      if (
        url.origin !== location.origin ||
        !['/properties', '/listings', '/search', '/dashboard/tenant/search'].includes(url.pathname)
      ) {
        throw new Error();
      }
    } catch {
      setInvalid(true);
      form.querySelector<HTMLInputElement>('input[name="url"]')?.focus();
      return;
    }
    const saved = await run(
      'save',
      { name: fields.get('name'), url: url.pathname + url.search },
      'Search saved.',
    );
    if (saved) form.reset();
  }
  return (
    <section id="saved-searches" tabIndex={-1} className={s.panel}>
      <div className={s.sectionHeading}>
        <h2>
          <Bookmark size={20} aria-hidden />
          Saved searches
        </h2>
        <Link className={s.link} href="/dashboard/tenant/search">
          Search properties
          <ArrowUpRight size={15} aria-hidden />
        </Link>
      </div>
      <p className={s.caption}>
        {!searches.length &&
          'Save a property search to revisit its filters without starting over. '}
        Saved properties and searches share the same allowance.
      </p>
      <form
        className={s.form}
        onSubmit={save}
        onChange={() => {
          setInvalid(false);
          if (feedback) setNotice('');
        }}
      >
        <label>
          Search name
          <input
            required
            name="name"
            maxLength={80}
            placeholder="e.g. Two bedrooms in Yaba"
            disabled={busy}
          />
        </label>
        <label>
          Search link
          <input
            required
            name="url"
            inputMode="url"
            autoCapitalize="none"
            disabled={busy}
            placeholder="Paste a PropatiBox search link"
            aria-invalid={invalid}
            aria-describedby={invalid ? 'search-error' : undefined}
          />
        </label>
        <button className={s.primary} disabled={busy}>
          <Plus size={17} aria-hidden />
          {busy && lastAction === 'save' ? 'Saving…' : 'Save search'}
        </button>
      </form>
      {invalid && (
        <p className={s.error} id="search-error" role="alert">
          Paste a search link from this PropatiBox site.
        </p>
      )}
      {feedback && (
        <p
          className={s.notice}
          data-tone={noticeKind}
          role={noticeKind === 'error' ? 'alert' : 'status'}
        >
          {feedback}
        </p>
      )}
      <ul className={s.searches}>
        {searches.map((search) => (
          <li key={search.id}>
            <Search size={17} aria-hidden />
            <Link href={search.url}>
              <strong>{search.name}</strong>
              <span>{search.url}</span>
            </Link>
            <button
              className={s.link}
              aria-label={`Remove ${search.name}`}
              disabled={busy}
              onClick={() => run('remove', { reference: search.id }, 'Search removed.')}
            >
              <Trash2 size={15} aria-hidden />
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
