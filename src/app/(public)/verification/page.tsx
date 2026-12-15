import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight, BadgeCheck, Check, ChevronDown, Circle, CircleCheck, FileCheck2,
  Fingerprint, Headphones, MapPinCheck, ShieldCheck, Video,
} from 'lucide-react';
import styles from './verification.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const copyText = await getTranslations();
  const description =
    copyText('publicInfo.verify');
  return {
    title: copyText('navigation.propertyVerification'),
    description,
    alternates: { canonical: '/verification' },
    openGraph: {
      title: copyText('discovery.propertyVerificationAtPropatiBox'),
      description,
      url: '/verification',
      images: [{ url: '/images/verification/certified-home.webp', alt: copyText('publicInfo.shield') }],
    },
  };
}

export default function VerificationPage() {
  const copyText = useTranslations();
  const checks = [
    {
      title: copyText('marketing.review'),
      icon: FileCheck2,
      summary: copyText('marketing.claim'),
      requirements: [
        copyText('marketing.deed'),
        copyText('discovery.buildingOrSurveyPlan'),
        copyText('marketing.governmentId'),
        copyText('marketing.tax'),
      ],
    },
    {
      title: copyText('discovery.identityMatch'),
      icon: Fingerprint,
      summary: copyText('marketing.identity'),
      requirements: [
        copyText('marketing.check'),
        copyText('marketing.selfie'),
      ],
    },
    {
      title: copyText('discovery.liveWalkthrough'),
      icon: Video,
      summary: copyText('discovery.aLiveVideoTourLetsUsCompareTheProperty'),
      requirements: [
        copyText('discovery.aGuidedTourOfTheInteriorAndExterior'),
        copyText('discovery.aQRCodeCheckToConfirmTheVideoIs'),
      ],
    },
    {
      title: copyText('discovery.onSiteInspection'),
      icon: MapPinCheck,
      summary: copyText('marketing.visit'),
      requirements: [
        copyText('discovery.aScheduledVisitWithAnInspector'),
        copyText('discovery.photosTakenOnSite'),
        copyText('marketing.report'),
      ],
    },
    {
      title: copyText('discovery.certification'),
      icon: BadgeCheck,
      summary: copyText('discovery.ourTeamReviewsAllTheEvidenceBeforeAwardingThe'),
      requirements: [
        copyText('discovery.approvalOfTheFourPreviousChecks'),
        copyText('discovery.aFinalReviewByAPropatiBoxAdministrator'),
      ],
    },
  ];
  const tiers = [
    { title: copyText('discovery.basic'), icon: Circle, text: copyText('marketing.waiting') },
    { title: copyText('common.verified'), icon: CircleCheck, text: copyText('marketing.approved') },
    { title: copyText('discovery.inspected'), icon: MapPinCheck, text: copyText('discovery.anInspectorHasVisitedAndApprovedTheProperty') },
    { title: copyText('common.certified'), icon: BadgeCheck, text: copyText('discovery.theListingHasPassedAllFiveChecks') },
  ];

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.container}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>
              <ShieldCheck size={18} aria-hidden /> {copyText('navigation.propertyVerification')}
            </p>
            <h1>{copyText('discovery.fiveChecks')}<br /><em>{copyText('discovery.oneCertifiedBadge')}</em></h1>
            <p className={styles.description}>
              {copyText('marketing.intro')}
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/properties?verifiedOnly=true">
                {copyText('discovery.viewCertifiedListings')} <ArrowRight size={18} aria-hidden />
              </Link>
              <Link className={styles.secondary} href="/properties">{copyText('discovery.browseAllListings')}</Link>
            </div>
          </div>
          <div className={styles.art}>
            <Image src="/images/verification/certified-home.webp" alt="" fill priority />
          </div>
        </div>
      </section>

      <section className={styles.container} aria-labelledby="checks-title">
        <h2 id="checks-title" className={styles.processTitle}>{copyText('navigation.howVerificationWorks')}</h2>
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
                  {copyText('discovery.requirements')} <span className="sr-only">for {title}</span>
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
          <h2 id="tiers-title">{copyText('discovery.whatEachBadgeMeans')}</h2>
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
            <h2>{copyText('discovery.verificationRejectedOrFrozen')}</h2>
            <p>{copyText('discovery.ifACheckIsRejectedReviewTheFeedbackAnd')}</p>
          </div>
          <Link href="/contact-us" className={styles.secondary}>{copyText('common.contactSupport')} <ArrowRight size={16} aria-hidden /></Link>
        </aside>
      </section>
    </div>
  );
}
