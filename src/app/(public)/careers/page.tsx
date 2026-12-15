import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight, Mail } from 'lucide-react';
import e from '../_components/editorial.module.css';
import s from './careers.module.css';
import { OpenRoles } from './open-roles';

export async function generateMetadata() {
  const copyText = await getTranslations();
  return {
    title: copyText('navigation.careers'),
    description: copyText('discovery.exploreOpenRolesAtPropatiBoxInLagosAndAbuja'),
    alternates: { canonical: '/careers' },
  };
}

export default function CareersPage() {
  const copyText = useTranslations();

  return (
    <div className={e.page}>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className={s.copy}>
            <p className={e.kicker}>{copyText('discovery.careersAtPropatiBox')}</p>
            <h1>
              {copyText('discovery.helpNigeria')}
              <br />
              <em>{copyText('marketing.home')}</em>
            </h1>
            <p className={e.intro}>
              {copyText('marketing.careers')}
            </p>
            <div className={e.actions}>
              <a className={e.button} href="#open-roles">
                {copyText('discovery.viewOpenRoles')} <ArrowDown size={17} />
              </a>
              <Link className={e.link} href="/about-us">
                {copyText('navigation.aboutPropatibox')} <ArrowUpRight size={17} />
              </Link>
            </div>
          </div>
        </div>
        <div aria-hidden className={`${e.scene} ${s.team}`} />
      </section>
      <section id="open-roles" className={`${e.wrap} ${s.roles}`}>
        <OpenRoles />
        <div className={s.general}>
          <div>
            <h2>{copyText('discovery.dontSeeYourRole')}</h2>
            <p>
              {copyText('discovery.emailYourCVTo')} <a href="mailto:careers@propati.ng">careers@propati.ng</a> {copyText('discovery.andTellUsWhatYoudLikeToWorkOn')}
            </p>
          </div>
          <a className={e.button} href="mailto:careers@propati.ng?subject=General%20application">
            <Mail size={17} /> {copyText('discovery.sendYourCV')}
          </a>
        </div>
      </section>
    </div>
  );
}
