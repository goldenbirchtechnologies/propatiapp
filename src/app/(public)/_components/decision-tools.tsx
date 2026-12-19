'use client';

import Link from 'next/link';
import { Fragment, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, ArrowUpRight, Calculator, Scale, UsersRound } from 'lucide-react';
import { useStaticLabel } from '@/i18n/labels';
import { DIRECTORY_SERVICE_OPTIONS } from '@/lib/agents/directory-options';
import type { AgentDirectoryFacets, AgentDirectoryResult } from '@/lib/agents/public-directory';
import { money, upfrontCost, type ComparisonListing } from '@/lib/comparison';
import { lowestCosts } from '../compare/comparison-data';
import { AgentAvatar, CredentialStatus } from '../find-agent/_components/agent-identity';
import {
  calculateMortgage,
  defaultLoan,
  limits,
  readSharedLoan,
  type Loan,
} from '../mortgage-calculator/mortgage';
import type { Selection } from './homepage';
import s from './home.module.css';

function usePreview<T>(url: string | null) {
  const [result, setResult] = useState<{ url: string; data: T | null }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let current = true;
    fetch(url, { signal: controller.signal })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (current) setResult({ url, data });
      })
      .catch(() => {
        if (current) setResult({ url, data: null });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [url]);
  return result?.url === url ? result?.data : undefined;
}

function Comparison({ compare, active }: { compare: Selection; active: boolean }) {
  const t = useTranslations();
  const [differences, setDifferences] = useState(false);
  const sample = !compare.ids.length;
  const response = usePreview<{ listings: ComparisonListing[] }>(
    active && !sample
      ? '/api/comparison?' + new URLSearchParams({ ids: compare.ids.join(',') })
      : null
  );
  const listings = (response?.listings ?? []).slice(0, 2);
  const low = lowestCosts(listings);
  const missing = t('common.notProvided');
  const values = sample
    ? [
        {
          title: 'Yaba',
          price: '₦2,400,000',
          deposit: '₦150,000',
          service: '₦180,000',
          furnished: t('common.yes'),
          verified: t('common.verified'),
          total: '₦2,730,000',
          best: true,
        },
        {
          title: 'Surulere',
          price: '₦2,400,000',
          deposit: '₦200,000',
          service: '₦240,000',
          furnished: t('common.no'),
          verified: missing,
          total: '₦2,840,000',
          best: false,
        },
      ]
    : listings.map((item) => {
        const costs = upfrontCost(item);
        const amount = (value: number | null) => (value == null ? missing : money(value));
        return {
          title: item.title,
          price:
            money(item.price) +
            (item.pricePeriod && item.pricePeriod !== 'total' ? ' / ' + item.pricePeriod : ''),
          deposit: amount(item.cautionDeposit),
          service: amount(item.serviceCharge),
          furnished: item.furnished ? t('common.yes') : t('common.no'),
          verified:
            item.verification.status === 'verified'
              ? t('common.verified')
              : item.verification.status === 'not_provided'
                ? missing
                : t('common.notVerified'),
          total: costs.unknown.length ? missing : amount(costs.total),
          best: low.upfront != null && costs.total === low.upfront,
        };
      });
  const rows = [
    ['price', sample ? t('portals.annual') : t('common.price')],
    ['deposit', t('common.cautionDeposit')],
    ['service', t('common.serviceCharge')],
    ['furnished', t('common.furnished')],
    ['verified', t('navigation.verification')],
    ['total', sample ? t('front.subtotal') : t('comparisonFields.estimatedUpfrontCost')],
  ] as const;
  const visible = rows.filter(
    ([key]) => !differences || values.length < 2 || values[0][key] !== values[1][key]
  );
  return (
    <>
      <div className={s.between}>
        <strong>{sample ? t('front.example') : t('navigation.compareProperties')}</strong>
        {values.length === 2 && (
          <label className={s.check}>
            <input
              type="checkbox"
              checked={differences}
              onChange={(e) => setDifferences(e.target.checked)}
            />
            {t('discovery.differencesOnly')}
          </label>
        )}
      </div>
      {values.length ? (
        <table className={s.matrix}>
          <thead>
            <tr>
              <th scope="col">{t(sample ? 'common.location' : 'common.property')}</th>
              {values.map((v, i) => (
                <th key={i} scope="col">
                  {v.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map(([key, label]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {values.map((v, i) => (
                  <td key={i} data-best={key === 'total' && v.best}>
                    {v[key]}
                  </td>
                ))}
              </tr>
            ))}
            {!visible.length && (
              <tr>
                <td colSpan={3}>{t('discovery.noDetailsMatchTheseFilters')}</td>
              </tr>
            )}
          </tbody>
        </table>
      ) : (
        <p role="status">
          {response === undefined ? t('common.loading') : t('discovery.weCouldntLoadProperties')}
        </p>
      )}
      <p className={s.note}>{t('front.compareHelp')}</p>
      <Link className={s.link} href={compare.href}>
        {compare.ids.length === 1 ? t('front.another') : t('front.openCompare')}{' '}
        <ArrowRight size={16} />
      </Link>
    </>
  );
}

const initialInputs = {
  price: String(defaultLoan.price),
  down: String(defaultLoan.down),
  rate: String(defaultLoan.rate),
  years: String(defaultLoan.years),
};
const fields = ['price', 'down', 'rate', 'years'] as const;

function Mortgage({
  draft,
  update,
  loan,
  href,
}: {
  draft: typeof initialInputs;
  update: (value: typeof initialInputs) => void;
  loan: Loan | null;
  href: string;
}) {
  const t = useTranslations();
  const labels = [
    t('discovery.propertyPrice') + ' (₦)',
    t('discovery.downPayment') + ' (₦)',
    t('propertyTools.annualInterestRate') + ' (%)',
    t('discovery.loanTerm') + ' (' + t('comparisonFields.years') + ')',
  ];
  return (
    <>
      <small>{t('front.example')}</small>
      <div className={s.fields}>
        {fields.map((key, i) => {
          const bound = limits[key];
          const max = key === 'down' ? Math.min(Number(draft.price), bound.max) : bound.max;
          const invalid =
            !draft[key] ||
            !Number.isFinite(Number(draft[key])) ||
            Number(draft[key]) < bound.min ||
            Number(draft[key]) > max;
          return (
            <label key={key}>
              {labels[i]}
              <input
                inputMode={key === 'rate' ? 'decimal' : 'numeric'}
                value={draft[key]}
                aria-invalid={invalid}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => {
                  const text = event.target.value.replaceAll(',', '').trim();
                  if ((key === 'rate' ? /^\d*(\.\d{0,2})?$/ : /^\d*$/).test(text))
                    update({ ...draft, [key]: text });
                }}
              />
              {invalid && (
                <small role="alert">
                  {bound.min.toLocaleString('en-NG')} – {max.toLocaleString('en-NG')}
                </small>
              )}
            </label>
          );
        })}
      </div>
      <div className={s.between}>
        <span>{t('discovery.estimatedMonthlyPayment')}</span>
        <output className={s.amount}>
          {loan ? money(Math.round(calculateMortgage(loan).monthly)) : '—'}
        </output>
      </div>
      <p className={s.note}>
        {t('propertyTools.estimatesExcludeFeesAndInsuranceYourLenderDeterminesThe')}
      </p>
      <div className={s.inlineLinks}>
        <Link className={s.link} href={href}>
          {t('front.calculator')} <ArrowRight size={15} />
        </Link>
        {loan && <Link href={'/homes?maxPrice=' + loan.price}>{t('front.budget')}</Link>}
        <Link href="/mortgage-calculator#financing-options">
          {t('discovery.exploreFinancingOptions')}
        </Link>
      </div>
    </>
  );
}

type Props = { location: string; compare: Selection; signedIn: boolean };

export default function DecisionTools({ location, compare, signedIn }: Props) {
  const t = useTranslations();
  const local = useStaticLabel();
  const [tool, setTool] = useState(0);
  const [draft, update] = useState(initialInputs);
  const hash = '#' + new URLSearchParams({ ...draft, rate: draft.rate.replace(/\.$/, '') });
  const loan = readSharedLoan(hash);
  const [area, setArea] = useState<string>();
  const [service, setService] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const territory =
    area ?? areas.find((value) => value.toLowerCase() === location.trim().toLowerCase()) ?? '';
  const params = new URLSearchParams();
  if (territory) params.set('territory', territory);
  if (service) params.set('service', service);
  const agents = usePreview<AgentDirectoryResult & { facets: AgentDirectoryFacets }>(
    tool === 2 ? '/api/public/agents?limit=1&' + params : null
  );
  useEffect(() => {
    if (agents?.facets) setAreas(agents.facets.territories.map((a) => a.value));
  }, [agents]);
  const agent = agents?.data?.[0];
  const directory = '/find-agent' + (params.size ? '?' + params + '#directory' : '');
  const calculator = '/mortgage-calculator' + (loan ? hash : '');
  const choices = [
    [Scale, t('navigation.compareProperties'), t('front.compareHint'), compare.href],
    [Calculator, t('front.calculator'), t('front.loanHint'), calculator],
    [UsersRound, t('navigation.findAnAgent'), t('front.agentHint'), directory],
  ] as const;
  return (
    <section className={s.tools} aria-labelledby="decide">
      <h2 id="decide">{t('front.decide')}</h2>
      <div className={s.toolGrid}>
        {choices.map(([Icon, name, hint, href], index) => (
          <Fragment key={index}>
            <div className={s.toolRow} data-active={index === tool}>
              <button
                type="button"
                onClick={() => setTool(index)}
                aria-pressed={index === tool}
                aria-controls={'tool-' + index}
              >
                <Icon size={23} />
                <span>
                  <strong>{name}</strong>
                  <small>{hint}</small>
                </span>
              </button>
              <Link href={href} prefetch={false} aria-label={name}>
                <ArrowUpRight size={20} />
              </Link>
            </div>
            <div id={'tool-' + index} className={s.toolPane} hidden={tool !== index}>
              {index === 0 ? (
                <Comparison active={tool === 0} compare={compare} />
              ) : index === 1 ? (
                <Mortgage draft={draft} update={update} loan={loan} href={calculator} />
              ) : (
                <>
                  <div className={s.fields}>
                    <label>
                      {t('common.location')}
                      <select value={territory} onChange={(e) => setArea(e.target.value)}>
                        <option value="">{t('front.allAreas')}</option>
                        {areas.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t('propertyTools.service')}
                      <select value={service} onChange={(e) => setService(e.target.value)}>
                        <option value="">{t('discovery.anyService')}</option>
                        {DIRECTORY_SERVICE_OPTIONS.map((v) => (
                          <option key={v} value={v}>
                            {local(v)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div aria-live="polite">
                    {agent ? (
                      <Link className={s.agent} href={'/agents/' + agent.id}>
                        <AgentAvatar agent={agent} />
                        <span>
                          <strong>{agent.name}</strong>
                          <small>
                            {[
                              agent.locations.slice(0, 2).join(', '),
                              agent.primaryExpertise || agent.services[0],
                              agent.yearsExperience != null &&
                                t('propertyTools.years', { count: agent.yearsExperience }),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                          <CredentialStatus status={agent.credentialStatus} />
                        </span>
                        <ArrowUpRight size={18} />
                      </Link>
                    ) : (
                      <p>
                        {agents === undefined
                          ? t('common.loading')
                          : agents
                            ? t('front.noAgents')
                            : t('discovery.searchFailed')}
                      </p>
                    )}
                  </div>
                  <div className={s.inlineLinks}>
                    <Link href={directory} className={s.link}>
                      {t('discovery.searchAgents')} <ArrowRight size={16} />
                    </Link>
                    <Link href="/find-agent#credentials">
                      {t('discovery.howWeVerifyCredentials')}
                    </Link>
                    {!signedIn && (
                      <Link href="/sign-up?role=agent">{t('discovery.joinTheDirectory')}</Link>
                    )}
                  </div>
                </>
              )}
            </div>
          </Fragment>
        ))}
      </div>
    </section>
  );
}
