import Link from 'next/link';
import { ArrowDown, ArrowUpRight, Mail } from 'lucide-react';
import e from '../_components/editorial.module.css';
import s from './careers.module.css';
import { OpenRoles } from './open-roles';

export const metadata = {
  title: 'Careers',
  description: 'Explore open roles at PropatiBox in Lagos and Abuja and apply to join our team.',
  alternates: { canonical: '/careers' },
};

export default function CareersPage() {
  return (
    <div className={e.page}>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className={s.copy}>
            <p className={e.kicker}>Careers at PropatiBox</p>
            <h1>
              Help Nigeria
              <br />
              <em>feel at home.</em>
            </h1>
            <p className={e.intro}>
              Join a small team making it easier to find a real home, check who’s behind a listing
              and sign a lease with confidence.
            </p>
            <div className={e.actions}>
              <a className={e.button} href="#open-roles">
                View open roles <ArrowDown size={17} />
              </a>
              <Link className={e.link} href="/about-us">
                About PropatiBox <ArrowUpRight size={17} />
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
            <h2>Don’t see your role?</h2>
            <p>
              Email your CV to <a href="mailto:careers@propati.ng">careers@propati.ng</a> and tell
              us what you’d like to work on.
            </p>
          </div>
          <a className={e.button} href="mailto:careers@propati.ng?subject=General%20application">
            <Mail size={17} /> Send your CV
          </a>
        </div>
      </section>
    </div>
  );
}
