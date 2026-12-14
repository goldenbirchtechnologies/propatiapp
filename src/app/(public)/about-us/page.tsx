import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, Award, BadgeCheck, Building2, FileCheck2,
  Fingerprint, MapPin, Scale, Wallet,
} from 'lucide-react';
import styles from './about.module.css';

const illustration = '/images/about/lagos-neighbourhood.webp';
const description =
  'PropatiBox connects tenants, landlords, agents and estate managers across Nigeria through verified listings, secure payments and clear tenancy agreements.';

export const metadata: Metadata = {
  title: 'About us',
  description,
  alternates: { canonical: '/about-us' },
  openGraph: {
    title: 'About PropatiBox',
    description,
    url: '/about-us',
    images: [{ url: illustration, alt: 'A couple walking past homes along the Lagos waterfront' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About PropatiBox',
    description,
    images: [illustration],
  },
};

const audiences = [
  {
    title: 'For tenants',
    text: 'Find verified homes, check who you’re renting from and get a receipt for every payment.',
    art: styles.map,
  },
  {
    title: 'For landlords',
    text: 'Confirm tenant identities, sign and stamp agreements, and track rent payments.',
    art: styles.document,
  },
  {
    title: 'For agents and estate managers',
    text: 'Show clients which checks a property has passed and manage the handover in one place.',
    art: styles.keys,
  },
];

const teamMembers = [
  { name: 'Chidi Okafor', role: 'Chief Executive Officer', initials: 'CO' },
  { name: 'Amina Bello', role: 'Chief Technology Officer', initials: 'AB' },
  { name: 'Emeka Nwosu', role: 'Head of Operations', initials: 'EN' },
  { name: 'Fatima Yusuf', role: 'General Counsel', initials: 'FY' },
];

const protections = [
  {
    icon: BadgeCheck,
    title: 'Property verification',
    text: 'Certification covers ownership documents, identity checks, a live video tour, an on-site inspection and a final review.',
  },
  {
    icon: Wallet,
    title: 'Payment protection',
    text: 'We hold rent and deposits until the agreed tenancy conditions are met and handover is confirmed.',
  },
  {
    icon: FileCheck2,
    title: 'Stamp duty',
    text: 'We process stamp duty through the official government gateway and include the certificate in your agreement.',
  },
  {
    icon: Fingerprint,
    title: 'Data protection',
    text: 'We handle personal information under Nigerian data protection rules. You can contact our data protection officer directly.',
  },
];

export default function AboutUsPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="about-heading">
        <div className={styles.container}>
          <p className={styles.eyebrow}>About PropatiBox</p>
          <h1 id="about-heading">Building trust in<br /> <em>Nigerian property.</em></h1>
          <p className={styles.description}>{description}</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/properties?verifiedOnly=true">
              Browse verified listings <ArrowRight size={18} aria-hidden />
            </Link>
            <Link className={styles.link} href="/contact-us">
              Talk to us <ArrowUpRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
        <div className={styles.scene} aria-hidden />
      </section>

      <section className={styles.split} aria-labelledby="mission-heading">
        <div>
          <p className={styles.eyebrow}>Our mission</p>
          <h2 id="mission-heading">A safer rental market for every Nigerian.</h2>
          <p className={styles.body}>
            Before you sign a lease, you should know who owns the home, what you’ll pay
            and when you’ll get the keys. We help everyone involved put those details in writing.
          </p>
        </div>
        <ul className={styles.audiences}>
          {audiences.map(({ title, text, art }) => (
            <li key={title}>
              <span className={art} aria-hidden />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.trust} aria-labelledby="trust-heading">
        <div className={styles.container}>
          <p className={styles.eyebrow}>Built for trust</p>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 id="trust-heading">How we protect you</h2>
            <Link className={styles.link} href="/verification">
              How verification works <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
          <ul className="mt-8 grid gap-8 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4 lg:gap-10">
            {protections.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <Icon className="mb-4" size={30} strokeWidth={1.6} aria-hidden />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.split} aria-labelledby="team-heading">
        <div>
          <p className={styles.eyebrow}>Leadership</p>
          <h2 id="team-heading">The people behind PropatiBox</h2>
        </div>
        <ul className="grid gap-x-6 gap-y-7 sm:grid-cols-2">
          {teamMembers.map(({ name, role, initials }) => (
            <li key={name} className="flex items-center gap-3">
              <span className={styles.initials} aria-hidden>{initials}</span>
              <div>
                <h3>{name}</h3>
                <p>{role}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.contact} aria-labelledby="contact-heading">
        <div className={styles.container}>
          <p className={styles.eyebrow}><MapPin size={16} aria-hidden /> Lagos, Nigeria</p>
          <h2 id="contact-heading">PropatiBox Technologies Ltd.</h2>
          <address className="mt-4 flex flex-wrap gap-x-5 gap-y-1 not-italic">
            <p className="w-full">15 Akin Adesola Street, Victoria Island, Lagos.</p>
            <a href="mailto:support@propati.ng">support@propati.ng</a>
            <a href="mailto:dpo@propati.ng">dpo@propati.ng</a>
          </address>
          <Link className={styles.primary} href="/contact-us">
            Contact us <ArrowUpRight size={18} aria-hidden />
          </Link>
        </div>
        <Image
          className={styles.bridge}
          src="/images/press/lagos-waterfront.webp"
          alt=""
          width={1942}
          height={809}
        />
      </section>

      <ul className={styles.credentials}>
        <li><Building2 size={16} aria-hidden /> Business registered</li>
        <li><Scale size={16} aria-hidden /> Stamp duty compliant</li>
        <li><Award size={16} aria-hidden /> NDPA 2023</li>
      </ul>
    </div>
  );
}
