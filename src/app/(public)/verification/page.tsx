import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight, BadgeCheck, Check, ChevronDown, Circle, CircleCheck, FileCheck2,
  Fingerprint, Headphones, MapPinCheck, ShieldCheck, Video,
} from 'lucide-react';
import styles from './verification.module.css';

const description =
  'Learn how PropatiBox checks ownership documents, confirms identity and inspects a property before certifying a listing.';

export const metadata: Metadata = {
  title: 'Property verification',
  description,
  alternates: { canonical: '/verification' },
  openGraph: {
    title: 'Property verification at PropatiBox',
    description,
    url: '/verification',
    images: [{ url: '/images/verification/certified-home.webp', alt: 'A model home with a green verification shield' }],
  },
};

const checks = [
  {
    title: 'Document review',
    icon: FileCheck2,
    summary: 'We check the owner’s claim to the property against their records.',
    requirements: [
      'Certificate of Occupancy or Deed of Assignment',
      'Building or survey plan',
      'Owner’s government-issued ID',
      'Tax clearance, if applicable',
    ],
  },
  {
    title: 'Identity match',
    icon: Fingerprint,
    summary: 'We match the owner’s identity to the name on the documents.',
    requirements: [
      'NIN or BVN check through Dojah',
      'A live selfie if an additional identity check is needed',
    ],
  },
  {
    title: 'Live walkthrough',
    icon: Video,
    summary: 'A live video tour lets us compare the property with its listing photos.',
    requirements: [
      'A guided tour of the interior and exterior',
      'A QR code check to confirm the video is live',
    ],
  },
  {
    title: 'On-site inspection',
    icon: MapPinCheck,
    summary: 'A PropatiBox inspector visits the address and records what they find.',
    requirements: [
      'A scheduled visit with an inspector',
      'Photos taken on site',
      'A signed inspection report',
    ],
  },
  {
    title: 'Certification',
    icon: BadgeCheck,
    summary: 'Our team reviews all the evidence before awarding the Certified badge.',
    requirements: [
      'Approval of the four previous checks',
      'A final review by a PropatiBox administrator',
    ],
  },
];

const tiers = [
  { title: 'Basic', icon: Circle, text: 'The listing is awaiting document approval.' },
  { title: 'Verified', icon: CircleCheck, text: 'We’ve reviewed and approved the ownership documents.' },
  { title: 'Inspected', icon: MapPinCheck, text: 'An inspector has visited and approved the property.' },
  { title: 'Certified', icon: BadgeCheck, text: 'The listing has passed all five checks.' },
];

export default function VerificationPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.container}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>
              <ShieldCheck size={18} aria-hidden /> Property verification
            </p>
            <h1>Five checks.<br /><em>One certified badge.</em></h1>
            <p className={styles.description}>
              From ownership documents to an in-person visit, see what we check before a property earns the PropatiBox Certified badge.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/properties?verifiedOnly=true">
                View certified listings <ArrowRight size={18} aria-hidden />
              </Link>
              <Link className={styles.secondary} href="/properties">Browse all listings</Link>
            </div>
          </div>
          <div className={styles.art}>
            <Image src="/images/verification/certified-home.webp" alt="" fill priority />
          </div>
        </div>
      </section>

      <section className={styles.container} aria-labelledby="checks-title">
        <h2 id="checks-title" className={styles.processTitle}>How verification works</h2>
        <ol className={styles.checks}>
          {checks.map(({ title, icon: Icon, summary, requirements }, index) => (
            <li key={title}>
              <div className={styles.symbol}>
                <Icon aria-hidden size={30} strokeWidth={1.7} />
                <span aria-hidden>{index + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{summary}</p>
              <details>
                <summary>
                  Requirements <span className="sr-only">for {title}</span>
                  <ChevronDown aria-hidden size={15} />
                </summary>
                <ul>
                  {requirements.map((item) => (
                    <li key={item}><Check aria-hidden size={15} />{item}</li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ol>

        <section className={styles.tiers} aria-labelledby="tiers-title">
          <h2 id="tiers-title">What each badge means</h2>
          <dl>
            {tiers.map(({ title, icon: Icon, text }) => (
              <div key={title}>
                <dt><Icon size={20} aria-hidden />{title}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </section>
        <aside className={styles.support}>
          <Headphones size={26} aria-hidden />
          <div>
            <h2>Verification rejected or frozen?</h2>
            <p>If a check is rejected, review the feedback and resubmit that step. If your verification is frozen, contact support to unlock it.</p>
          </div>
          <Link href="/contact-us" className={styles.secondary}>Contact support <ArrowRight size={16} aria-hidden /></Link>
        </aside>
      </section>
    </div>
  );
}
