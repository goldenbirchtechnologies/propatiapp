import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, Clock3, Mail, MapPin, Phone } from 'lucide-react';
import e from '../_components/editorial.module.css';
import s from './contact.module.css';
import { ContactForm } from './contact-form';

export async function generateMetadata() {
  const copyText = await getTranslations();
  return {
    title: copyText('navigation.contactUs'),
    description: copyText('discovery.getHelpWithAPropertyOrContactOurTeams'),
    alternates: { canonical: '/contact-us' },
  };
}

const offices = [
  {
    city: 'Lagos (HQ)',
    address: '15 Akin Adesola Street, Victoria Island, Lagos',
    phone: '+234 1 234 5678',
    email: 'lagos@propati.ng',
  },
  {
    city: 'Abuja',
    address: '22 Usuma Street, Maitama, Abuja',
    phone: '+234 9 888 9999',
    email: 'abuja@propati.ng',
  },
  {
    city: 'Port Harcourt',
    address: '7 Old Aba Road, GRA Phase 2, Port Harcourt',
    phone: '+234 84 333 2222',
    email: 'ph@propati.ng',
  },
];

export default function ContactUsPage() {
  const copyText = useTranslations();

  return (
    <div className={e.page}>
      <section className={`${e.hero} ${s.contact}`}>
        <div className={`${e.wrap} ${s.split}`}>
          <div className={s.copy}>
            <p className={e.kicker}>{copyText('navigation.contactUs')}</p>
            <h1>
              {copyText('discovery.letsTalk')} <em>property.</em>
            </h1>
            <p className={e.intro}>
              {copyText('discovery.haveAQuestionAboutAListingYourTenancyOr')}
            </p>
            <p className={s.response}>
              <Clock3 size={17} /> {copyText('discovery.weReplyWithinOneBusinessDay')}
            </p>
          </div>
          <div aria-hidden className={`${e.scene} ${s.bridge}`} />
          <ContactForm />
        </div>
      </section>
      <section className={`${e.wrap} ${s.offices}`}>
        <h2>{copyText('discovery.ourOffices')}</h2>
        <div className={s.locations}>
          {offices.map((o) => (
            <address key={o.city}>
              <h3>{o.city}</h3>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.address)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPin size={17} />
                {o.address}
                <ArrowUpRight size={15} />
              </a>
              <a href={`tel:${o.phone.replace(/\s/g, '')}`}>
                <Phone size={16} />
                {o.phone}
              </a>
              <a href={`mailto:${o.email}`}>
                <Mail size={17} />
                {o.email}
              </a>
            </address>
          ))}
        </div>
        <div className={s.support}>
          <div>
            <h3>{copyText('marketing.help')}</h3>
            <p>{copyText('discovery.wePrioritiseTenancyPaymentAndVerificationIssues')}</p>
          </div>
          <a className={e.link} href="mailto:support@propati.ng">
            support@propati.ng <ArrowUpRight size={17} />
          </a>
        </div>
      </section>
    </div>
  );
}
