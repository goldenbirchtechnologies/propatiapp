'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Building2, Check, House, KeyRound, UsersRound, Plus } from 'lucide-react';
import { labels, money, plans, price, rolePlans } from '@/lib/plans';
import { collectionFees } from '@/lib/collection-fees';
import config from '@/config/platform-config.json';
import PixelCard from '@/components/PixelCard';
import pixelCardStyles from '@/components/PixelCard.module.css';
import styles from './pricing.module.css';

const roles = [
  { key: 'landlord', name: 'Landlords', icon: House },
  { key: 'agent', name: 'Agents', icon: UsersRound },
  { key: 'estate_manager', name: 'Estate managers', icon: Building2 },
  { key: 'tenant', name: 'Tenants', icon: KeyRound },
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
  const [role, setRole] = useState(roles.find((r) => r.key === initialRole)?.key ?? 'landlord');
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
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div>
          <h1>Plans and pricing</h1>
          <p>Start free. Choose a plan as your portfolio, listings or team grows.</p>
          <a href="#fees">
            Estimate a service charge payment <ArrowRight size={17} />
          </a>
        </div>
        <div className={styles.photo}>
          <Image
            src="/images/home/architecture.webp"
            alt=""
            priority
            fill
            sizes="(max-width: 700px) 100vw, 40vw"
            className="object-cover"
          />
        </div>
      </section>
      <section aria-label="Compare plans">
        <div className={styles.bar}>
          <div className={styles.roles} role="group" aria-label="Account type">
            {roles.map(({ key, name, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={role === key}
                onClick={() => setRole(key)}
              >
                <Icon size={17} aria-hidden />
                {name}
              </button>
            ))}
          </div>
          {!tenant && (
            <div className={styles.toggle} role="group" aria-label="Billing interval">
              <button aria-pressed={!annual} onClick={() => setAnnual(false)}>
                Monthly
              </button>
              <button aria-pressed={annual} onClick={() => setAnnual(true)}>
                Annual <span>Save 15%</span>
              </button>
            </div>
          )}
        </div>
        <div className={styles.cards} data-size={ids.length} aria-live="polite">
          {ids.map((id, i) => {
            const p = plans[id],
              primary = i === 1 && !tenant;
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
              <PixelCard
                key={id}
                className={`${pixelCardStyles.subscriptionPixelCard} ${
                  primary ? pixelCardStyles.subscriptionPixelCardPrimary : ''
                }`}
                colors={['#006c49', '#10b981', '#82f5c1']}
                glowColor="#10b981"
                shape="square"
                origin="pointer"
                gap={8}
                pixelSize={2}
                speed={24}
                revealDuration={650}
                spotlight={0.35}
                glow={0.55}
                opacity={0.48}
                fade={0.7}
                trigger="hover"
                clickPulse
                intro
                introDelay={i * 80}
                radius={16}
                theme="light"
              >
                <article data-primary={primary} className={styles.cardContent}>
                  <h2>{p.name}</h2>
                  <p className={styles.price}>
                    <strong>{money(price(id, cadence))}</strong>{' '}
                    {p.monthly ? (tenant ? 'once' : annual ? '/ year' : '/ month') : 'forever'}
                  </p>
                  <p className={styles.note}>
                    {!p.monthly
                      ? 'No card required'
                      : tenant
                        ? 'Requires an identity check'
                        : annual
                          ? 'Save ' + money(p.monthly * 1200 - price(id, cadence)) + ' per year'
                          : 'Billed monthly'}
                  </p>
                  <Link href={href} className={styles.cta}>
                    {isSignedIn
                      ? p.monthly
                        ? 'Review plan'
                        : 'View my plan'
                      : p.monthly
                        ? 'Choose ' + p.name
                        : 'Start free'}
                    <ArrowRight size={16} />
                  </Link>
                  <dl>
                    {Object.entries(p.limits).map(([key, n]) => (
                      <div key={key}>
                        <dt>{labels[key]}</dt>
                        <dd>{n.toLocaleString('en-NG')}</dd>
                      </div>
                    ))}
                  </dl>
                  <ul>
                    {p.features.map((f) => (
                      <li key={f}>
                        <Check size={16} aria-hidden />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {p.cap > 0 && (
                    <button
                      className={styles.estimate}
                      onClick={() => {
                        setEstate(id);
                        document.getElementById('fees')?.scrollIntoView();
                      }}
                    >
                      Estimate {p.feeBps / 100}% fee · {money(p.cap * 100)} cap{' '}
                      <ArrowRight size={15} />
                    </button>
                  )}
                </article>
              </PixelCard>
            );
          })}
        </div>
        <p className={styles.caption}>
          {tenant
            ? 'Searching, signing agreements and accessing receipts are free.'
            : 'Eligible accounts can try the first paid tier free for 14 days.'}{' '}
          Prices exclude applicable VAT.{' '}
          {role === 'estate_manager' && (
            <Link href="/contact-us">Managing over 500 units? Request a quote.</Link>
          )}{' '}
          {!isSignedIn && (
            <Link href="/sign-in?redirect_url=%2Fsubscription">Already a member? Sign in</Link>
          )}
        </p>
      </section>
      <section id="fees" className={styles.calc}>
        <div>
          <h2>What will a resident pay?</h2>
          <p>Estimate a local online payment. The estate receives the full service charge.</p>
          <label>
            Estate plan
            <select value={estate} onChange={(e) => setEstate(e.target.value)}>
              {rolePlans('estate_manager').map((id) => (
                <option key={id} value={id}>
                  {plans[id].name} · {plans[id].feeBps / 100}% capped at{' '}
                  {money(plans[id].cap * 100)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Service charge (₦)
            <input
              value={value}
              inputMode="decimal"
              onChange={(e) => setValue(e.target.value)}
              aria-invalid={!valid}
            />
          </label>
        </div>
        <div aria-live="polite" className={styles.result}>
          {valid ? (
            <dl>
              {[
                ['Service charge', fee.base],
                ['PropatiBox fee', fee.platformFee],
                ['VAT on fee', fee.vat],
                ['Estimated processing', fee.gateway],
                ['Resident total', fee.amount],
              ].map(([name, n]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{money(Number(n))}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>Enter a positive naira amount with up to two decimal places.</p>
          )}
        </div>
      </section>
      <section className={styles.faq} style={{ marginBottom: 56 }}>
        <h2>Marketplace fees</h2>
        <div>
          <dl>
            {[
              ['First lease', rules.long_term_rent.initialPlatformFeeRate],
              ['Lease renewal', rules.long_term_rent.renewalPlatformFeeRate],
              ['Short stay, paid by host', rules.shortlet.platformCommissionRate],
              ['Property sale', rules.property_sale.platformCommissionRate],
              ['Caution deposit', 0],
            ].map(([label, rate]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{Number((Number(rate) * 100).toFixed(2))}%</dd>
              </div>
            ))}
          </dl>
          <p>
            These fees apply separately from your subscription. Agency, legal and processing charges
            may also apply.
          </p>
        </div>
      </section>
      <section className={styles.faq}>
        <h2>Common questions</h2>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={18} aria-hidden />
              </summary>
              <p>{a}</p>
            </details>
          ))}
          <Link href="/contact-us">
            Contact our team <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
