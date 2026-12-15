'use client';

import { useTranslations } from 'next-intl';
import * as React from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CheckCircle2, Send } from 'lucide-react';
import e from '../_components/editorial.module.css';
import s from './contact.module.css';

export function ContactForm() {
  const copyText = useTranslations();

  const [loading, setLoading] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const payload = {
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      phone: String(fd.get('phone') || '').trim() || undefined,
      subject: String(fd.get('subject') || '').trim() || undefined,
      message: String(fd.get('message') || '').trim(),
    };
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || copyText('discovery.couldNotSendMessage'));
      setSubmitted(true);
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'We couldn’t send your message. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`${e.panel} ${s.form}`}>
      {submitted ? (
        <div className={s.success} role="status">
          <CheckCircle2 size={38} />
          <h2>{copyText('discovery.messageSent')}</h2>
          <p>Thanks for getting in touch. We’ll reply to your email within one business day.</p>
          <div className={e.actions}>
            <button className={e.button} onClick={() => setSubmitted(false)}>
              {copyText('discovery.sendAnother')}
            </button>
            <Link className={e.link} href="/listings">
              {copyText('dashboard.browseListings')} <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <h2>{copyText('discovery.sendAMessage')}</h2>
          <form className={e.fields} onSubmit={handleSubmit}>
            <div className={s.row}>
              <label>
                {copyText('common.fullName')}
                <input
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  placeholder={copyText('workflow.name')}
                />
              </label>
              <label>
                {copyText('common.phone')} <span>{copyText('workspace.optional')}</span>
                <input name="phone" type="tel" autoComplete="tel" placeholder="+234 801 234 5678" />
              </label>
            </div>
            <label>
              {copyText('authentication.emailAddress')}
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>
            <label>
              {copyText('dashboard.subject')} <span>{copyText('workspace.optional')}</span>
              <input name="subject" placeholder={copyText('discovery.whatsThisAbout')} />
            </label>
            <label>
              {copyText('dashboard.message')}
              <textarea
                name="message"
                required
                minLength={10}
                rows={4}
                placeholder={copyText('support.howCanWeHelp')}
              />
            </label>
            {error && (
              <p role="alert" className={s.error}>
                <AlertCircle size={16} />
                {error}
              </p>
            )}
            <button className={e.button} type="submit" disabled={loading}>
              {loading ? copyText('common.sending') : copyText('discovery.sendMessage')} <Send size={16} />
            </button>
            <p className={s.privacy}>
              By sending this message you agree to our{' '}
              <Link href="/privacy-policy">{copyText('navigation.privacyPolicy')}</Link>.
            </p>
          </form>
        </>
      )}
    </div>
  );
}
