'use client';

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
    city: 'Lagos',
    mode: 'Hybrid',
    type: 'Full-time',
    team: 'Engineering',
    icon: CodeXml,
    desc: 'Build accessible, fast ways to browse homes, verify a listing and sign an agreement in Next.js.',
  },
  {
    title: 'Product Designer',
    city: 'Lagos',
    mode: 'Remote',
    type: 'Full-time',
    team: 'Design',
    icon: PenTool,
    desc: 'Design the steps renters, landlords and agents take to verify a property, pay a deposit and start a tenancy.',
  },
  {
    title: 'Operations Associate — Verification',
    city: 'Abuja',
    mode: 'On-site',
    type: 'Full-time',
    team: 'Operations',
    icon: ClipboardCheck,
    desc: 'Review documents, check identities and arrange property inspections with agents and landlords.',
  },
  {
    title: 'Growth & Partnerships Lead',
    city: 'Lagos',
    mode: 'Hybrid',
    type: 'Full-time',
    team: 'Growth',
    icon: Handshake,
    desc: 'Work with landlords, agents and estate managers to bring more verified properties to the marketplace.',
  },
];

const cities = ['All locations', ...new Set(roles.map((role) => role.city))];

export function OpenRoles() {
  const [city, setCity] = useState(cities[0]);
  const visible = roles.filter((role) => city === cities[0] || role.city === city);
  return (
    <>
      <div className={s.top}>
        <h2 aria-live="polite">
          Open roles <sup>{visible.length}</sup>
        </h2>
        <div className={s.filters} role="group" aria-label="Filter roles by location">
          {cities.map((option) => (
            <button key={option} aria-pressed={city === option} onClick={() => setCity(option)}>
              {option}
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
            <span className={s.teamName}>{role.team}</span>
            <h3>{role.title}</h3>
            <p>{role.desc}</p>
          </div>
          <div className={s.meta}>
            <span>
              <MapPin size={16} />
              {role.city} · {role.mode}
            </span>
            <span>
              <Clock size={16} />
              {role.type}
            </span>
          </div>
          <a
            className={e.outline}
            aria-label={`Apply for ${role.title}`}
            href={`mailto:careers@propati.ng?subject=Application:%20${encodeURIComponent(role.title)}`}
          >
            Apply <ArrowUpRight size={16} />
          </a>
        </article>
      ))}
    </>
  );
}
