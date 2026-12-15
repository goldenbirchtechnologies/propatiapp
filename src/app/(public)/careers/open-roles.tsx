'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  ArrowUpRight,
  MapPin,
  Clock,
  CodeXml,
  PenTool,
  ClipboardCheck,
  Handshake,
} from 'lucide-react';
import e from '../_components/editorial.module.css';
import s from './careers.module.css';

const roles = [
  {
    title: 'Senior Frontend Engineer',
    titleKey: 'discovery.seniorFrontendEngineer',
    city: 'Lagos',
    modeKey: 'publicInfo.hybrid',
    typeKey: 'publicInfo.fullTime',
    teamKey: 'publicInfo.engineering',
    icon: CodeXml,
    descKey: 'publicInfo.frontend',
  },
  {
    title: 'Product Designer',
    titleKey: 'discovery.productDesigner',
    city: 'Lagos',
    modeKey: 'publicInfo.remote',
    typeKey: 'publicInfo.fullTime',
    teamKey: 'publicInfo.design',
    icon: PenTool,
    descKey: 'publicInfo.product',
  },
  {
    title: 'Operations Associate — Verification',
    titleKey: 'discovery.operationsAssociateVerification',
    city: 'Abuja',
    modeKey: 'publicInfo.office',
    typeKey: 'publicInfo.fullTime',
    teamKey: 'publicInfo.operations',
    icon: ClipboardCheck,
    descKey: 'publicInfo.associate',
  },
  {
    title: 'Growth & Partnerships Lead',
    titleKey: 'discovery.growthPartnershipsLead',
    city: 'Lagos',
    modeKey: 'publicInfo.hybrid',
    typeKey: 'publicInfo.fullTime',
    teamKey: 'publicInfo.growth',
    icon: Handshake,
    descKey: 'publicInfo.lead',
  },
] as const;

const cities: string[] = ['All locations', ...new Set(roles.map((role) => role.city))];

export function OpenRoles() {
  const copyText = useTranslations();

  const [city, setCity] = useState(cities[0]);
  const visible = roles.filter((role) => city === cities[0] || role.city === city);
  return (
    <>
      <div className={s.top}>
        <h2 aria-live="polite">
          {copyText('discovery.openRoles')} <sup>{visible.length}</sup>
        </h2>
        <div className={s.filters} role="group" aria-label={copyText('discovery.filterRolesByLocation')}>
          {cities.map((option) => (
            <button key={option} aria-pressed={city === option} onClick={() => setCity(option)}>
              {option === cities[0] ? copyText('discovery.allLocations') : option}
            </button>
          ))}
        </div>
      </div>
      {visible.map(({ icon: Icon, ...role }) => (
        <article key={role.title} className={s.role}>
          <span className={s.icon}>
            <Icon size={23} strokeWidth={1.65} />
          </span>
          <div>
            <span className={s.teamName}>{copyText(role.teamKey)}</span>
            <h3>{copyText(role.titleKey)}</h3>
            <p>{copyText(role.descKey)}</p>
          </div>
          <div className={s.meta}>
            <span>
              <MapPin size={16} />
              {role.city} · {copyText(role.modeKey)}
            </span>
            <span>
              <Clock size={16} />
              {copyText(role.typeKey)}
            </span>
          </div>
          <a
            className={e.outline}
            aria-label={copyText('publicInfo.applyFor', { role: copyText(role.titleKey) })}
            href={`mailto:careers@propati.ng?subject=Application:%20${encodeURIComponent(role.title)}`}
          >
            {copyText('discovery.apply')} <ArrowUpRight size={16} />
          </a>
        </article>
      ))}
    </>
  );
}
