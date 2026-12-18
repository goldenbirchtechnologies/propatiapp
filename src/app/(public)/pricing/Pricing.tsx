'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  House,
  KeyRound,
  Plus,
  UsersRound,
} from 'lucide-react';
import { labels, money, plans, price, rolePlans } from '@/lib/plans';
import { collectionFees } from '@/lib/collection-fees';
import config from '@/config/platform-config.json';
import styles from './pricing.module.css';

const roles = [
  {
    key: 'landlord',
    name: 'Landlord',
    description: 'For your own portfolio',
    icon: House,
  },
  {
    key: 'agent',
    name: 'Agent',
    description: 'For listings and leads',
    icon: UsersRound,
  },
  {
    key: 'estate_manager',
    name: 'Estate manager',
    description: 'For managed communities',
    icon: Building2,
  },
  {
    key: 'tenant',
    name: 'Tenant',
    description: 'For finding your next home',
    icon: KeyRound,
  },
];

const faq = [
  [
    'How do properties and listings count?',
    'A property is an asset you manage. Each public advert uses a listing slot. A building with three flats advertised separately uses one property and three listing slots. Drafts have their own limits.',
  ],
  [
    'What does an agent assignment use?',
    'An active listing assignment uses an agent marketing slot. The property stays with its owner. Agents still need the owner’s permission to publish.',
  ],
  [
    'How are estate limits shared?',
    'All organisations owned by the same estate manager share one allowance. A building with 12 flats uses one building and 12 managed units.',
  ],
  [
    'When will I be charged?',
    'Eligible accounts can start a 14-day trial of the first paid tier from their dashboard without a card. A paid plan starts after payment. Automatic renewal is optional.',
  ],
  [
    'What happens if I cancel?',
    'You keep paid access through the end of your billing period. Existing records remain accessible. If you exceed a free limit, free up capacity or upgrade before adding more.',
  ],
  [
    'Does verification guarantee approval?',
    'No. Tenant verification requires a successful identity check. Landlords still review each application.',
  ],
];

const marketplaceFees = (rules: typeof config.transactionFees) => [
  ['First lease', rules.long_term_rent.initialPlatformFeeRate],
  ['Lease renewal', rules.long_term_rent.renewalPlatformFeeRate],
  ['Short stay, paid by host', rules.shortlet.platformCommissionRate],
  ['Property sale', rules.property_sale.platformCommissionRate],
  ['Caution deposit', 0],
];

export default function Pricing({
  vatEnabled,
  initialRole,
  initialAnnual = false,
}: {
  vatEnabled: boolean;
  initialRole?: string;
  initialAnnual?: boolean;
}) {
  const { isSignedIn } = useAuth();
  const [role, setRole] = useState(roles.find((item) => item.key === initialRole)?.key ?? 'landlord');
  const [annual, setAnnual] = useState(initialAnnual);
  const [estate, setEstate] = useState('ESTATE_STARTER');
  const [value, setValue] = useState('100000');
  const ids = rolePlans(role);
  const tenant = role === 'tenant';
  const cadence = tenant ? 'once' : annual ? 'annual' : 'monthly';
  const valid = /^\d{1,10}(\.\d{1,2})?$/.test(value) && Number(value) > 0;
  const fee = collectionFees('service_charge', valid ? Math.round(Number(value) * 100) : 1, {
    plan: estate,
    vat: vatEnabled,
  });
  const rules = config.transactionFees;
  const activeRole = roles.find((item) => item.key === role) ?? roles[0];

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="pricing-title">
        <div className={styles.heroCopy}>
          <p className={styles.kicker}>Plans that fit the work</p>
          <h1 id="pricing-title">The right tools for every property role.</h1>
          <p className={styles.heroLead}>
            Simple plans for landlords, agents, estate managers and tenants, with room to grow.
          </p>
          <div className={styles.heroActions}>
            <a href="#plans" className={styles.primaryAction}>
              Compare plans <ArrowRight size={16} aria-hidden />
            </a>
            <a href="#fees" className={styles.textAction}>
              Estimate a service charge <ArrowRight size={15} aria-hidden />
            </a>
          </div>
          <div className={styles.heroFacts} aria-label="Pricing highlights">
            <span>Start free</span>
            <span>15% annual saving</span>
            <span>Pay in naira</span>
          </div>
        </div>
        <div className={styles.heroVisual}>
          <Image
            src="/images/home/architecture.webp"
            alt="A bright contemporary property interior"
            priority
            fill
            sizes="(max-width: 790px) 100vw, 42vw"
            className={styles.heroImage}
          />
          <div className={styles.imageCaption}>
            <span>One clearer view</span>
            <span>From first listing to full estate operations</span>
          </div>
        </div>
      </section>

      <section id="plans" className={styles.plansSection} aria-labelledby="plans-heading">
        <div className={styles.sectionIntro}>
          <div>
            <p className={styles.kicker}>Choose your path</p>
            <h2 id="plans-heading">Plans built around your role.</h2>
          </div>
          <p>
            Start with what you need today. Your account can move to a larger plan when the work
            does.
          </p>
        </div>

        <div className={styles.roleRail} role="group" aria-label="Choose an account type">
          {roles.map(({ key, name, description, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={role === key}
              className={styles.roleButton}
              onClick={() => setRole(key)}
            >
              <span className={styles.roleIcon} aria-hidden>
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span className={styles.roleText}>
                <strong>{name}</strong>
                <small>{description}</small>
              </span>
              <ArrowRight className={styles.roleArrow} size={15} aria-hidden />
            </button>
          ))}
        </div>

        <div className={styles.planToolbar}>
          <div>
            <p className={styles.selectedRole}>Showing plans for {activeRole.name.toLowerCase()}</p>
            <p className={styles.toolbarNote}>{activeRole.description}</p>
          </div>
          {!tenant && (
            <div className={styles.billingSwitch} role="group" aria-label="Billing interval">
              <button
                type="button"
                aria-pressed={!annual}
                onClick={() => setAnnual(false)}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={annual}
                onClick={() => setAnnual(true)}
              >
                Annual <span>Save 15%</span>
              </button>
            </div>
          )}
        </div>

        <div className={styles.planGrid} data-size={ids.length} aria-live="polite">
          <div key={`${role}-${cadence}`} className={styles.planGridInner}>
            {ids.map((id, i) => {
              const p = plans[id];
              const primary = i === 1 && !tenant;
              const free = !p.monthly;
              const review = '/subscription?' + new URLSearchParams({ plan: id, cadence });
              const href = isSignedIn
                ? review
                : '/sign-up?' +
                  new URLSearchParams({
                    role,
                    redirect_url: p.monthly
                      ? '/onboarding?' + new URLSearchParams({ plan: id, cadence })
                      : '/onboarding',
                  });

              return (
                <article
                  key={id}
                  className={styles.planCard}
                  data-primary={primary}
                  data-free={free}
                >
                  <div className={styles.planCardTop}>
                    <div className={styles.planHeading}>
                      <div>
                        {primary && <p className={styles.recommended}>Recommended</p>}
                        <h3>{p.name}</h3>
                      </div>
                      {free && <span className={styles.freeMark}>Free to start</span>}
                    </div>
                    <p className={styles.planBenefit}>{p.features[0]}</p>
                    <p className={styles.price}>
                      <strong>{money(price(id, cadence))}</strong>{' '}
                      <span>{p.monthly ? (tenant ? 'once' : annual ? '/ year' : '/ month') : 'forever'}</span>
                    </p>
                    <p className={styles.planNote}>
                      {!p.monthly
                        ? 'No card required'
                        : tenant
                          ? 'One-time purchase with identity verification'
                          : annual
                            ? `Save ${money(p.monthly * 1200 - price(id, cadence))} per year`
                            : 'Billed monthly'}
                    </p>
                  </div>

                  <Link href={href} className={`${styles.planCta} ${primary ? styles.planCtaPrimary : ''}`}>
                    {isSignedIn
                      ? p.monthly
                        ? 'Review plan'
                        : 'View my plan'
                      : p.monthly
                        ? `Choose ${p.name}`
                        : 'Start free'}
                    <ArrowRight size={16} aria-hidden />
                  </Link>

                  <div className={styles.planDetails}>
                    <p className={styles.detailsLabel}>Included capacity</p>
                    <dl className={styles.limits}>
                      {Object.entries(p.limits).map(([key, n]) => (
                        <div key={key}>
                          <dt>{labels[key]}</dt>
                          <dd>{n.toLocaleString('en-NG')}</dd>
                        </div>
                      ))}
                    </dl>
                    <ul className={styles.features}>
                      {p.features.map((feature) => (
                        <li key={feature}>
                          <Check size={15} aria-hidden />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {p.cap > 0 && (
                    <button
                      type="button"
                      className={styles.estimateLink}
                      onClick={() => {
                        setEstate(id);
                        document.getElementById('fees')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      Estimate {p.feeBps / 100}% fee, cap {money(p.cap * 100)}
                      <ArrowRight size={14} aria-hidden />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </div>

        <div className={styles.planFootnote}>
          <p>
            {tenant
              ? 'Searching, signing agreements and accessing receipts are free.'
              : 'Eligible accounts can try the first paid tier free for 14 days.'}{' '}
            Prices exclude applicable VAT.
          </p>
          <div>
            {role === 'estate_manager' && (
              <Link href="/contact-us">Managing over 500 units? Request a quote.</Link>
            )}
            {!isSignedIn && (
              <Link href="/sign-in?redirect_url=%2Fsubscription">Already a member? Sign in</Link>
            )}
          </div>
        </div>
      </section>

      <section id="fees" className={styles.calculator} aria-labelledby="fees-heading">
        <div className={styles.calculatorCopy}>
          <p className={styles.kicker}>Service-charge calculator</p>
          <h2 id="fees-heading">Know what residents pay.</h2>
          <p>
            See the full online payment before you send an invoice. The estate receives the full
            service charge.
          </p>

          <div className={styles.formFields}>
            <label htmlFor="estate-plan">
              Estate plan
              <span className={styles.fieldHint}>Collection fee changes with the plan.</span>
              <span className={styles.selectWrap}>
                <select id="estate-plan" value={estate} onChange={(event) => setEstate(event.target.value)}>
                  {rolePlans('estate_manager').map((id) => (
                    <option key={id} value={id}>
                      {plans[id].name} | {plans[id].feeBps / 100}% capped at {money(plans[id].cap * 100)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden />
              </span>
            </label>
            <label htmlFor="service-charge">
              Service charge (₦)
              <span className={styles.fieldHint}>Use a positive amount with up to two decimals.</span>
              <input
                id="service-charge"
                value={value}
                inputMode="decimal"
                onChange={(event) => setValue(event.target.value)}
                aria-invalid={!valid}
                aria-describedby={!valid ? 'service-charge-error' : undefined}
              />
              {!valid && (
                <span id="service-charge-error" className={styles.errorText} role="alert">
                  Enter a valid positive naira amount.
                </span>
              )}
            </label>
          </div>
        </div>

        <div aria-live="polite" className={styles.receipt}>
          <div className={styles.receiptHeader}>
            <div>
              <p className={styles.receiptLabel}>Estimated resident payment</p>
              <p className={styles.receiptPlan}>{plans[estate]?.name || 'Estate plan'}</p>
            </div>
            <span className={styles.receiptStatus}>Live estimate</span>
          </div>
          {valid ? (
            <dl className={styles.receiptRows}>
              {[
                ['Service charge', fee.base],
                ['PropatiBox fee', fee.platformFee],
                ['VAT on fee', fee.vat],
                ['Estimated processing', fee.gateway],
                ['Resident total', fee.amount],
              ].map(([name, n], index) => (
                <div key={name} data-total={index === 4}>
                  <dt>{name}</dt>
                  <dd>{money(Number(n))}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={styles.invalidReceipt}>Enter a valid amount to see the payment breakdown.</p>
          )}
          <p className={styles.receiptNote}>
            {vatEnabled
              ? 'VAT is included on the platform fee.'
              : 'VAT is shown when enabled for this account.'}
          </p>
        </div>
      </section>

      <section className={styles.referenceSection} aria-labelledby="marketplace-fees-heading">
        <div className={styles.referenceIntro}>
          <p className={styles.kicker}>Marketplace reference</p>
          <h2 id="marketplace-fees-heading">Fees outside your subscription.</h2>
          <p>These rates apply to marketplace transactions and are separate from your plan.</p>
        </div>
        <div className={styles.feeReference}>
          <dl>
            {marketplaceFees(rules).map(([label, rate]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{Number((Number(rate) * 100).toFixed(2))}%</dd>
              </div>
            ))}
          </dl>
          <p>
            Agency, legal and processing charges may also apply. See the transaction terms for the
            full treatment of each fee.
          </p>
        </div>
      </section>

      <section className={styles.faqSection} aria-labelledby="faq-heading">
        <div className={styles.faqIntro}>
          <p className={styles.kicker}>Questions, answered</p>
          <h2 id="faq-heading">Common questions.</h2>
          <p>Still deciding? Our team can help you choose a starting point.</p>
          <Link href="/contact-us" className={styles.contactLink}>
            Contact our team <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        <div className={styles.faqList}>
          {faq.map(([question, answer]) => (
            <details key={question}>
              <summary>
                <span>{question}</span>
                <Plus size={18} aria-hidden />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
