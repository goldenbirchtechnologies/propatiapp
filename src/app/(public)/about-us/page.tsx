import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, Award, BadgeCheck, Building2, FileCheck2,
  Fingerprint, MapPin, Scale, Wallet,
} from 'lucide-react';
import styles from './about.module.css';

const illustration = '/images/about/lagos-neighbourhood.webp';

export async function generateMetadata(): Promise<Metadata> {
  const copyText = await getTranslations();
  const description =
    copyText('publicInfo.about');
  return {
    title: copyText('discovery.aboutUs'),
    description,
    alternates: { canonical: '/about-us' },
    openGraph: {
      title: copyText('navigation.aboutPropatibox'),
      description,
      url: '/about-us',
      images: [{ url: illustration, alt: copyText('publicInfo.waterfront') }],
    },
    twitter: {
      card: 'summary_large_image',
      title: copyText('navigation.aboutPropatibox'),
      description,
      images: [illustration],
    },
  };
}

const teamMembers = [
  { name: 'Chidi Okafor', role: 'Chief Executive Officer', initials: 'CO' },
  { name: 'Amina Bello', role: 'Chief Technology Officer', initials: 'AB' },
  { name: 'Emeka Nwosu', role: 'Head of Operations', initials: 'EN' },
  { name: 'Fatima Yusuf', role: 'General Counsel', initials: 'FY' },
];

export default function AboutUsPage() {
  const copyText = useTranslations();
  const audiences = [
    {
      title: copyText('discovery.forTenants'),
      text: copyText('marketing.tenants'),
      art: styles.map,
    },
    {
      title: copyText('discovery.forLandlords'),
      text: copyText('marketing.landlords'),
      art: styles.document,
    },
    {
      title: copyText('discovery.forAgentsAndEstateManagers'),
      text: copyText('discovery.showClientsWhichChecksAPropertyHasPassedAnd'),
      art: styles.keys,
    },
  ];
  const protections = [
    {
      icon: BadgeCheck,
      title: copyText('navigation.propertyVerification'),
      text: copyText('marketing.checks'),
    },
    {
      icon: Wallet,
      title: copyText('discovery.paymentProtection'),
      text: copyText('marketing.hold'),
    },
    {
      icon: FileCheck2,
      title: copyText('common.stampDuty'),
      text: copyText('marketing.stamp'),
    },
    {
      icon: Fingerprint,
      title: copyText('marketing.privacy'),
      text: copyText('marketing.privacyBody'),
    },
  ];

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="about-heading">
        <div className={styles.container}>
          <p className={styles.eyebrow}>{copyText('navigation.aboutPropatibox')}</p>
          <h1 id="about-heading">{copyText('discovery.buildingTrustIn')}<br /> <em>{copyText('discovery.nigerianProperty')}</em></h1>
          <p className={styles.description}>{copyText('publicInfo.about')}</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/properties?verifiedOnly=true">
              {copyText('discovery.browseVerifiedListings')} <ArrowRight size={18} aria-hidden />
            </Link>
            <Link className={styles.link} href="/contact-us">
              {copyText('discovery.talkToUs')} <ArrowUpRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
        <div className={styles.scene} aria-hidden />
      </section>

      <section className={styles.split} aria-labelledby="mission-heading">
        <div>
          <p className={styles.eyebrow}>{copyText('discovery.ourMission')}</p>
          <h2 id="mission-heading">{copyText('discovery.aSaferRentalMarketForEveryNigerian')}</h2>
          <p className={styles.body}>
            {copyText('marketing.mission')}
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
          <p className={styles.eyebrow}>{copyText('discovery.builtForTrust')}</p>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 id="trust-heading">{copyText('discovery.howWeProtectYou')}</h2>
            <Link className={styles.link} href="/verification">
              {copyText('navigation.howVerificationWorks')} <ArrowRight size={17} aria-hidden />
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
          <p className={styles.eyebrow}>{copyText('discovery.leadership')}</p>
          <h2 id="team-heading">{copyText('discovery.thePeopleBehindPropatiBox')}</h2>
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
            {copyText('navigation.contactUs')} <ArrowUpRight size={18} aria-hidden />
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
        <li><Building2 size={16} aria-hidden /> {copyText('marketing.registered')}</li>
        <li><Scale size={16} aria-hidden /> {copyText('marketing.compliant')}</li>
        <li><Award size={16} aria-hidden /> NDPA 2023</li>
      </ul>
    </div>
  );
}
