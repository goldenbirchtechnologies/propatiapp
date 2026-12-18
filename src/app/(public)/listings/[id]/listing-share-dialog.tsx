'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';
import {
  Building2,
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import styles from './listing-detail.module.css';

type ListingShareDialogProps = {
  listingId: string;
  title: string;
  location: string;
  price: string;
  image?: string;
  children: ReactNode;
};

export function ListingShareDialog({
  listingId,
  title,
  location,
  price,
  image,
  children,
}: ListingShareDialogProps) {
  const t = useTranslations();
  const fieldId = useId();
  const qrId = useId();
  const input = useRef<HTMLInputElement>(null);
  const session = useRef(0);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qr, setQr] = useState('');
  const [qrError, setQrError] = useState(false);
  const summary = [location, price].filter(Boolean).join(' · ');
  const shareText = [title, summary, url].filter(Boolean).join('\n');

  function changeOpen(nextOpen: boolean) {
    session.current += 1;
    setOpen(nextOpen);
    setCopied(false);
    setCopying(false);
    setSharing(false);
    setNotice('');
    setError('');
    setShowQr(false);
    setQr('');
    setQrError(false);
    if (nextOpen)
      setUrl(new URL(`/listings/${encodeURIComponent(listingId)}`, window.location.origin).href);
  }

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!showQr || !url) return;
    let cancelled = false;
    setQr('');
    setQrError(false);
    import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(url, {
          width: 256,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#181D1A', light: '#FFFFFF' },
        }),
      )
      .then((data) => {
        if (!cancelled) setQr(data);
      })
      .catch(() => {
        if (!cancelled) setQrError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [showQr, url]);

  async function copyLink() {
    const currentSession = session.current;
    setCopying(true);
    setCopied(false);
    setNotice('');
    setError('');
    try {
      await navigator.clipboard.writeText(url);
      if (currentSession === session.current) setCopied(true);
    } catch {
      if (currentSession !== session.current) return;
      input.current?.focus();
      input.current?.select();
      setError(t('listingShare.copyFailed'));
    } finally {
      if (currentSession === session.current) setCopying(false);
    }
  }

  async function shareMore() {
    setNotice('');
    setError('');
    const data = { title, text: summary, url };
    if (!navigator.share || (navigator.canShare && !navigator.canShare(data))) {
      input.current?.focus();
      input.current?.select();
      setNotice(t('listingShare.shareUnavailable'));
      return;
    }
    const currentSession = session.current;
    setSharing(true);
    try {
      await navigator.share(data);
    } catch (cause) {
      if (
        currentSession === session.current &&
        !(cause instanceof Error && cause.name === 'AbortError')
      ) {
        setError(t('listingShare.shareFailed'));
      }
    } finally {
      if (currentSession === session.current) setSharing(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.shareOverlay} />
        <Dialog.Content
          aria-describedby={undefined}
          className={`listing-detail-page ${styles.page} ${styles.shareDialog}`}
        >
          <header className={styles.shareHeader}>
            <Dialog.Title>{t('listingShare.title')}</Dialog.Title>
            <Dialog.Close className={styles.shareClose} aria-label={t('listingShare.close')}>
              <X size={18} aria-hidden="true" />
            </Dialog.Close>
          </header>

          <div className={styles.sharePreview}>
            {image && !imageFailed ? (
              <img src={image} alt={title} onError={() => setImageFailed(true)} />
            ) : (
              <span className={styles.shareImageFallback}>
                <Building2 size={26} aria-hidden="true" />
              </span>
            )}
            <div>
              <p className={styles.sharePropertyTitle} title={title}>
                {title}
              </p>
              <p className={styles.shareSummary}>{summary}</p>
            </div>
          </div>

          <div className={styles.shareLink}>
            <label htmlFor={fieldId}>{t('listingShare.directLink')}</label>
            <div className={styles.shareCopyRow}>
              <input
                ref={input}
                id={fieldId}
                type="text"
                readOnly
                value={url}
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                onClick={copyLink}
                disabled={copying}
                aria-busy={copying}
                className={styles.shareCopyButton}
              >
                {copied ? (
                  <Check size={17} aria-hidden="true" />
                ) : (
                  <Copy size={17} aria-hidden="true" />
                )}
                <span aria-live="polite">
                  {t(copied ? 'workspace.copied' : 'workflow.copyLink')}
                </span>
              </button>
            </div>
          </div>

          <div className={styles.shareChannels}>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.shareChannel}
            >
              <span>
                <MessageCircle size={18} aria-hidden="true" />
              </span>
              WhatsApp
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(shareText)}`}
              className={styles.shareChannel}
            >
              <span>
                <Mail size={18} aria-hidden="true" />
              </span>
              {t('common.email')}
            </a>
            <button
              type="button"
              onClick={() => setShowQr((value) => !value)}
              aria-expanded={showQr}
              aria-controls={qrId}
              className={styles.shareChannel}
            >
              <span>
                <QrCode size={18} aria-hidden="true" />
              </span>
              {t('listingShare.qrCode')}
            </button>
            <button
              type="button"
              onClick={shareMore}
              disabled={sharing}
              aria-busy={sharing}
              className={styles.shareChannel}
            >
              <span>
                <Share2 size={18} aria-hidden="true" />
              </span>
              {t('listingShare.moreOptions')}
            </button>
          </div>

          {notice && (
            <p role="status" className={styles.shareNotice}>
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className={styles.shareError}>
              {error}
            </p>
          )}
          {showQr && (
            <div id={qrId} className={styles.shareQrPanel}>
              {qrError ? (
                <p role="alert" className={styles.shareError}>
                  {t('listingShare.qrFailed')}
                </p>
              ) : qr ? (
                <>
                  <img
                    src={qr}
                    alt={t('listingShare.qrAlt', { property: title })}
                    width={256}
                    height={256}
                  />
                  <p>{t('listingShare.qrHint')}</p>
                  <a
                    href={qr}
                    download={`propatibox-${listingId}.png`}
                    className={styles.shareDownload}
                  >
                    <Download size={16} aria-hidden="true" />
                    {t('listingShare.downloadQr')}
                  </a>
                </>
              ) : (
                <div role="status" className={styles.shareQrLoading}>
                  {t('listingShare.generatingQr')}
                </div>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
