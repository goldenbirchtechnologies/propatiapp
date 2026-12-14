import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import { ArrowDown, ArrowRight, BriefcaseBusiness, House, KeyRound, Plus } from 'lucide-react';
import { MAX_COMPARE_LISTINGS } from '@/lib/compare-selection';
import styles from './how-it-works.module.css';

const description =
  'See how tenants, landlords and agents use PropatiBox to find, list and rent homes in Nigeria.';

export const metadata: Metadata = {
  title: 'How it works',
  description,
  alternates: { canonical: '/how-it-works' },
  openGraph: {
    title: 'How PropatiBox works',
    description,
    url: '/how-it-works',
    images: [{ url: '/images/how-it-works/homecoming.webp', alt: 'A couple arriving at their new home in Lagos' }],
  },
};

const guides = [
  {
    role: 'Tenant',
    icon: KeyRound,
    heading: 'Rent a home in three steps',
    steps: [
      {
        title: 'Shortlist homes',
        body: `Filter by neighbourhood and budget. Save your favourites and compare up to ${MAX_COMPARE_LISTINGS} homes side by side, including fees and verification status.`,
        link: 'Compare homes',
        href: '/compare',
      },
      {
        title: 'Inspect and apply',
        body: 'Message the landlord or agent to arrange a viewing. Check the property, confirm the total move-in cost and submit your application.',
        link: 'How verification works',
        href: '/verification',
      },
      {
        title: 'Sign and move in',
        body: 'Review and sign your tenancy agreement, pay rent and collect your keys. Find receipts and request repairs in your dashboard.',
        link: 'Tenancy agreements',
        href: '/agreements',
      },
    ],
  },
  {
    role: 'Landlord',
    icon: House,
    heading: 'Let a home in three steps',
    steps: [
      {
        title: 'List your property',
        body: 'Register your property, add photos and describe the available unit. Set the rent, list extra charges and submit your documents for verification.',
        link: 'List a property',
        href: '/sign-up?role=landlord',
      },
      {
        title: 'Choose a tenant',
        body: 'Reply to enquiries and schedule inspections. Review applications and screening results before agreeing on rent and a move-in date.',
        link: 'How verification works',
        href: '/verification',
      },
      {
        title: 'Hand over the keys',
        body: 'Send the tenancy agreement for signature and confirm payment. Record the handover, track rent and manage repairs from your dashboard.',
        link: 'Tenancy agreements',
        href: '/agreements',
      },
    ],
  },
  {
    role: 'Agent',
    icon: BriefcaseBusiness,
    heading: 'Manage a letting in three steps',
    steps: [
      {
        title: 'Set up your listing',
        body: 'Complete your agent profile and confirm permission from the owner. Choose an assigned property and add photos, pricing and availability.',
        link: 'Get started as an agent',
        href: '/sign-up?role=agent',
      },
      {
        title: 'Arrange viewings',
        body: 'Match enquiries to suitable homes, explain the verification status and schedule inspections. Share applications with the owner for review.',
        link: 'How verification works',
        href: '/verification',
      },
      {
        title: 'Coordinate the handover',
        body: 'Confirm the agreed terms with both parties, follow up on signatures and arrange key collection. Track the deal and your commission in your dashboard.',
        link: 'Tenancy agreements',
        href: '/agreements',
      },
    ],
  },
];

const questions = [
  {
    question: 'What does a verification badge mean?',
    answer: 'A verified badge can reflect document or identity checks. An inspected badge means an inspector has visited the property. Certification includes a final review by PropatiBox. Open the listing to see which checks are complete.',
  },
  {
    question: 'What should I check during a viewing?',
    answer: 'Test the taps, check the power supply and look for signs of damp. Ask how the building handles waste, security and repairs. Check that the unit you see matches the photos and details in the listing.',
  },
  {
    question: 'What costs should I confirm before signing?',
    answer: 'Ask for a written breakdown of the rent, deposit, service charge and any agency or agreement fees. Confirm which charges recur, which are refundable and when each payment is due.',
  },
];

function StepConnector() {
  return (
    <svg className={styles.connector} viewBox="0 0 240 40" fill="none" aria-hidden="true">
      <path d="M2 28Q110 -12 233 25" stroke="currentColor" strokeWidth="1.6" strokeDasharray="5 7" strokeLinecap="round" />
      <path d="m226 17 10 9-13 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function HowItWorksPage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="how-heading">
        <div className={styles.container}>
          <div>
            <p className={styles.eyebrow}>How it works</p>
            <h1 id="how-heading">
              From search<br />
              <em>
                to keys.
                <svg viewBox="0 0 250 18" fill="none" aria-hidden="true">
                  <path d="M3 14C62 -1 176 -6 247 12C181 5 85 7 3 17Z" fill="currentColor" />
                </svg>
              </em>
            </h1>
            <p className={styles.description}>{description}</p>
            <div className={styles.actions}>
              <Link className={styles.primary} href="/properties/rent">
                Browse rentals <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a className={styles.secondary} href="#steps">
                See the steps <ArrowDown size={17} aria-hidden="true" />
              </a>
            </div>
          </div>
          <Image
            src="/images/how-it-works/homecoming.webp"
            alt="A couple carrying a moving box to their new home by the Lagos lagoon"
            width={1672}
            height={941}
            priority
            className={styles.art}
          />
        </div>
      </section>

      <section className={styles.container} id="steps" aria-label="Step-by-step guides">
        <Tabs.Root defaultValue="Tenant" className={styles.guides}>
          <Tabs.List className={styles.tabs} aria-label="Choose your role">
            {guides.map(({ role, icon: Icon }) => (
              <Tabs.Trigger key={role} value={role}>
                <Icon size={17} aria-hidden="true" />
                {role}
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
                    <span className={styles.number}>Step 0{index + 1}</span>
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
            <h2 id="questions-heading">Common questions</h2>
            <Link className={styles.link} href="/contact-us">
              Contact our team <ArrowRight size={16} aria-hidden="true" />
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
