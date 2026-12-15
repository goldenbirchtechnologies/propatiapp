import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import { ArrowDown, ArrowRight, BriefcaseBusiness, House, KeyRound, Plus } from 'lucide-react';
import { MAX_COMPARE_LISTINGS } from '@/lib/compare-selection';
import styles from './how-it-works.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const copyText = await getTranslations();
  const description =
    copyText('publicInfo.how');
  return {
    title: copyText('navigation.howItWorks'),
    description,
    alternates: { canonical: '/how-it-works' },
    openGraph: {
      title: copyText('discovery.howPropatiBoxWorks'),
      description,
      url: '/how-it-works',
      images: [{ url: '/images/how-it-works/homecoming.webp', alt: copyText('publicInfo.arrival') }],
    },
  };
}

function StepConnector() {
  return (
    <svg className={styles.connector} viewBox="0 0 240 40" fill="none" aria-hidden="true">
      <path d="M2 28Q110 -12 233 25" stroke="currentColor" strokeWidth="1.6" strokeDasharray="5 7" strokeLinecap="round" />
      <path d="m226 17 10 9-13 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function HowItWorksPage() {
  const copyText = useTranslations();
  const guides = [
    {
      role: 'Tenant',
      icon: KeyRound,
      heading: copyText('discovery.rentAHomeInThreeSteps'),
      steps: [
        {
          title: copyText('discovery.shortlistHomes'),
          body: copyText('marketing.compare', { value: MAX_COMPARE_LISTINGS }),
          link: 'Compare homes',
          href: '/compare',
        },
        {
          title: copyText('discovery.inspectAndApply'),
          body: copyText('discovery.messageTheLandlordOrAgentToArrangeAViewing'),
          link: 'How verification works',
          href: '/verification',
        },
        {
          title: copyText('discovery.signAndMoveIn'),
          body: copyText('marketing.move'),
          link: 'Tenancy agreements',
          href: '/agreements',
        },
      ],
    },
    {
      role: 'Landlord',
      icon: House,
      heading: copyText('discovery.letAHomeInThreeSteps'),
      steps: [
        {
          title: copyText('marketing.list'),
          body: copyText('marketing.register'),
          link: 'List a property',
          href: '/sign-up?role=landlord',
        },
        {
          title: copyText('discovery.chooseATenant'),
          body: copyText('marketing.choose'),
          link: 'How verification works',
          href: '/verification',
        },
        {
          title: copyText('discovery.handOverTheKeys'),
          body: copyText('marketing.handover'),
          link: 'Tenancy agreements',
          href: '/agreements',
        },
      ],
    },
    {
      role: 'Agent',
      icon: BriefcaseBusiness,
      heading: copyText('discovery.manageALettingInThreeSteps'),
      steps: [
        {
          title: copyText('marketing.setup'),
          body: copyText('discovery.completeYourAgentProfileAndConfirmPermissionFromThe'),
          link: 'Get started as an agent',
          href: '/sign-up?role=agent',
        },
        {
          title: copyText('discovery.arrangeViewings'),
          body: copyText('discovery.matchEnquiriesToSuitableHomesExplainTheVerificationStatus'),
          link: 'How verification works',
          href: '/verification',
        },
        {
          title: copyText('discovery.coordinateTheHandover'),
          body: copyText('marketing.finish'),
          link: 'Tenancy agreements',
          href: '/agreements',
        },
      ],
    },
  ];
  const questions = [
    {
      question: copyText('discovery.whatDoesAVerificationBadgeMean'),
      answer: copyText('marketing.badge'),
    },
    {
      question: copyText('discovery.whatShouldICheckDuringAViewing'),
      answer: copyText('discovery.testTheTapsCheckThePowerSupplyAndLook'),
    },
    {
      question: copyText('marketing.costs'),
      answer: copyText('marketing.costsBody'),
    },
  ];

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="how-heading">
        <div className={styles.container}>
          <div>
            <p className={styles.eyebrow}>{copyText('navigation.howItWorks')}</p>
            <h1 id="how-heading">
              {copyText('discovery.fromSearch')}<br />
              <em>
                {copyText('discovery.toKeys')}
                <svg viewBox="0 0 250 18" fill="none" aria-hidden="true">
                  <path d="M3 14C62 -1 176 -6 247 12C181 5 85 7 3 17Z" fill="currentColor" />
                </svg>
              </em>
            </h1>
            <p className={styles.description}>{copyText('publicInfo.how')}</p>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/properties/rent">
                {copyText('discovery.browseRentals')} <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a className={styles.secondary} href="#steps">
                {copyText('discovery.seeTheSteps')} <ArrowDown size={17} aria-hidden="true" />
              </a>
            </div>
          </div>
          <Image
            src="/images/how-it-works/homecoming.webp"
            alt={copyText('discovery.aCoupleCarryingAMovingBoxToTheirNew')}
            width={1672}
            height={941}
            priority
            className={styles.art}
          />
        </div>
      </section>

      <section className={styles.container} id="steps" aria-label={copyText('discovery.stepByStepGuides')}>
        <Tabs.Root defaultValue="Tenant" className={styles.guides}>
          <Tabs.List className={styles.tabs} aria-label={copyText('discovery.chooseYourRole')}>
            {guides.map(({ role, icon: Icon }) => (
              <Tabs.Trigger key={role} value={role}>
                <Icon size={17} aria-hidden="true" />
                {role === 'Tenant' ? copyText('navigation.tenant') : role === 'Landlord' ? copyText('navigation.landlord') : copyText('navigation.agent')}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          {guides.map(({ role, heading, steps }) => (
            <Tabs.Content key={role} value={role} className={styles.guide}>
              <h2>{heading}</h2>
              <ol className={styles.steps}>
                {steps.map(({ title, body, link, href }, index) => (
                  <li key={title}>
                    <div className={styles.spot} aria-hidden="true" />
                    {index < steps.length - 1 && <StepConnector />}
                    <span className={styles.number}>{copyText('common.step')} 0{index + 1}</span>
                    <h3>{title}</h3>
                    <p>{body}</p>
                    <Link className={styles.link} href={href}>
                      {link} <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ol>
            </Tabs.Content>
          ))}
        </Tabs.Root>
      </section>

      <section className={styles.faq} aria-labelledby="questions-heading">
        <div className={styles.container}>
          <div>
            <h2 id="questions-heading">{copyText('support.commonQuestions')}</h2>
            <Link className={styles.link} href="/contact-us">
              {copyText('discovery.contactOurTeam')} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className={styles.questions}>
            {questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>
                  {question}
                  <Plus size={19} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
