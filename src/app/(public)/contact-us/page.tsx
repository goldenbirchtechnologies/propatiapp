import { ArrowUpRight, Clock3, Mail, MapPin, Phone } from 'lucide-react';
import e from '../_components/editorial.module.css';
import s from './contact.module.css';
import { ContactForm } from './contact-form';

export const metadata = {
  title: 'Contact us',
  description: 'Get help with a property or contact our teams in Lagos, Abuja and Port Harcourt.',
  alternates: { canonical: '/contact-us' },
};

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
  return (
    <div className={e.page}>
      <section className={`${e.hero} ${s.contact}`}>
        <div className={`${e.wrap} ${s.split}`}>
          <div className={s.copy}>
            <p className={e.kicker}>Contact us</p>
            <h1>
              Let’s talk <em>property.</em>
            </h1>
            <p className={e.intro}>
              Have a question about a listing, your tenancy or how PropatiBox works? Send us a
              message and we’ll help you take the next step.
            </p>
            <p className={s.response}>
              <Clock3 size={17} /> We reply within one business day.
            </p>
          </div>
          <div aria-hidden className={`${e.scene} ${s.bridge}`} />
          <ContactForm />
        </div>
      </section>
      <section className={`${e.wrap} ${s.offices}`}>
        <h2>Our offices</h2>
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
            <h3>Need help with an active transaction?</h3>
            <p>We prioritise tenancy, payment and verification issues.</p>
          </div>
          <a className={e.link} href="mailto:support@propati.ng">
            support@propati.ng <ArrowUpRight size={17} />
          </a>
        </div>
      </section>
    </div>
  );
}
