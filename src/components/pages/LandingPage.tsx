'use client';

import { useTranslations } from 'next-intl';
import NextImage from 'next/image';
import Link from 'next/link';
import { SignInButton, SignUpButton } from '@clerk/nextjs';

export function LandingPage() {
  const copyText = useTranslations();

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes propLogoPop {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.08); }
        }
      ` }}></style>
      <div className="min-h-screen theme-landing app-layout">
      {/* Header */}
      <header className="sticky top-0 z-50" style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" style={{ height: '64px' }}>
          <div className="flex items-center justify-between h-full">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2.5">
              <video
                src="/brand/Transform_static_logo_into_motion_202608041922.mp4"
                poster="/brand/propatibox-logo-dark.jpg"
                autoPlay
                loop
                muted
                playsInline
                width="40"
                height="40"
                className="w-10 h-10 rounded-lg object-cover bg-[#0A0F18]"
              />
              <span className="text-2xl font-heading font-bold tracking-tight" style={{ color: 'var(--text)' }}>
                PropatiBox
              </span>
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-8">
              <Link href="/listings" className="text-sm font-medium transition-colors hover:text-[var(--accent)]" style={{ color: 'var(--text)' }}>
                {copyText('navigation.listings')}
              </Link>
              <Link href="/about-us" className="text-sm font-medium transition-colors hover:text-[var(--accent)]" style={{ color: 'var(--text)' }}>
                {copyText('navigation.about')}
              </Link>
              <Link href="/contact-us" className="text-sm font-medium transition-colors hover:text-[var(--accent)]" style={{ color: 'var(--text)' }}>
                {copyText('common.contact')}
              </Link>
            </div>

            {/* Auth Buttons */}
            <div className="flex items-center gap-3">
              <SignInButton>
                {copyText('navigation.signIn')}
              </SignInButton>
              <SignUpButton>
                {copyText('navigation.getStarted')}
              </SignUpButton>
            </div>
          </div>
        </nav>

        {/* Search Bar */}
        <div className="border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center gap-3">
              <div className="flex-1 max-w-2xl relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <input
                  type="text"
                  placeholder="Search properties in Lagos, Abuja, Port Harcourt..."
                  className="inp-field pl-10"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                />
              </div>
              <div className="flex gap-2">
                <button className="btn btn-secondary text-sm px-4">{copyText('common.allTypes')}</button>
                <button className="btn btn-secondary text-sm px-4">{copyText('navigation.rent')}</button>
                <button className="btn btn-secondary text-sm px-4">{copyText('navigation.buy')}</button>
                <button className="btn btn-secondary text-sm px-4">{copyText('navigation.shortLet')}</button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main>
        <section className="relative overflow-hidden" style={{ padding: 'var(--space-hero) var(--space-lg)' }}>
          <div className="max-w-7xl mx-auto">
            <div className="text-center max-w-3xl mx-auto">
              <h1 className="font-heading font-extrabold mb-6" style={{ fontSize: 'var(--text-hero)', color: 'var(--text)' }}>
                Find Your Perfect{' '}
                <span style={{ color: 'var(--accent)' }}>{copyText('common.property')}</span>
                in Nigeria
              </h1>
              <p className="text-lg mb-8 max-w-2xl mx-auto" style={{ color: 'var(--muted)', lineHeight: 1.7 }}>
                Rent, buy, or list properties with confidence. Verified listings, secure payments, 
                and professional agents across Lagos, Abuja, and major Nigerian cities.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <SignUpButton>
                  Start Free →
                </SignUpButton>
                <Link href="/listings" className="btn btn-secondary text-lg px-8 py-4 w-full sm:w-auto">
                  {copyText('dashboard.browseListings')}
                </Link>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-16 max-w-4xl mx-auto">
              {[
                { label: 'Active Listings', value: '12,500+' },
                { label: 'Verified Agents', value: '2,300+' },
                { label: 'Happy Tenants', value: '45,000+' },
                { label: 'Cities Covered', value: '18+' },
              ].map((stat) => (
                <div key={stat.label} className="text-center p-6 rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="text-3xl font-heading font-bold mb-1" style={{ color: 'var(--accent)' }}>{stat.value}</div>
                  <div className="text-sm" style={{ color: 'var(--muted)' }}>{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Featured Categories */}
        <section style={{ padding: 'var(--space-section) var(--space-lg)' }}>
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-8">
              <h2 className="font-heading font-bold" style={{ fontSize: '1.5rem', color: 'var(--text)' }}>
                Popular Categories
              </h2>
              <Link href="/listings" className="text-sm font-medium" style={{ color: 'var(--accent)' }}>
                {copyText('dashboard.browseListings')}
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: 'Apartments', icon: '🏢', count: '5,200' },
                { label: 'Houses', icon: '🏠', count: '3,100' },
                { label: 'Short-lets', icon: '🏖️', count: '1,800' },
                { label: 'Land', icon: '🟫', count: '950' },
                { label: 'Commercial', icon: '🏢', count: '680' },
                { label: 'Shared', icon: '🤝', count: '420' },
              ].map((cat) => (
                <Link
                  key={cat.label}
                  href={`/properties?type=${cat.label.toLowerCase()}`}
                  className="card p-6 text-center hover:border-[var(--accent)] transition-colors"
                >
                  <div className="text-4xl mb-3">{cat.icon}</div>
                  <div className="font-heading font-bold" style={{ color: 'var(--text)' }}>{cat.label}</div>
                  <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{cat.count} listings</div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="bg-[var(--surface)]" style={{ padding: 'var(--space-section) var(--space-lg)' }}>
          <div className="max-w-7xl mx-auto">
            <h2 className="font-heading font-bold text-center mb-12" style={{ fontSize: '1.5rem', color: 'var(--text)' }}>
              {copyText('discovery.howPropatiBoxWorks')}
            </h2>
            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  step: '01',
                  title: 'Search & Discover',
                  desc: 'Browse thousands of verified properties with photos, videos, and virtual tours.',
                },
                {
                  step: '02',
                  title: 'Connect & Apply',
                  desc: 'Message landlords directly, schedule viewings, and submit applications securely.',
                },
                {
                  step: '03',
                  title: 'Sign & Move In',
                  desc: 'Digital agreements, secure payments, and a clear move-in process.',
                },
              ].map((item) => (
                <div key={item.step} className="text-center p-6" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card-lg)' }}>
                  <div className="text-4xl font-heading font-bold mb-4" style={{ color: 'var(--accent)' }}>{item.step}</div>
                  <h3 className="font-heading font-bold mb-2" style={{ color: 'var(--text)' }}>{item.title}</h3>
                  <p style={{ color: 'var(--muted)' }}>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section style={{ padding: 'var(--space-section) var(--space-lg)' }}>
          <div className="max-w-3xl mx-auto text-center">
            <div className="card p-12" style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent2))', border: 'none' }}>
              <h2 className="font-heading font-bold mb-4" style={{ fontSize: '2rem', color: '#1a1a1a' }}>
                Ready to Find Your Home?
              </h2>
              <p className="mb-8" style={{ color: 'rgba(26, 26, 26, 0.8)', fontSize: '1.1rem' }}>
                Join thousands of Nigerians who trust PropatiBox for their property needs.
              </p>
              <SignUpButton>
                Create Free Account
              </SignUpButton>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)', padding: 'var(--space-section) var(--space-lg)' }}>
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <Link href="/" className="flex items-center gap-2.5 mb-4">
                <video
                  src="/brand/Transform_static_logo_into_motion_202608041922.mp4"
                  poster="/brand/propatibox-logo-dark.jpg"
                  autoPlay
                  loop
                  muted
                  playsInline
                  width="32"
                  height="32"
                  className="w-8 h-8 rounded-lg object-cover bg-[#0A0F18]"
                />
                <span className="text-xl font-heading font-bold" style={{ color: 'var(--text)' }}>PropatiBox</span>
              </Link>
              <p className="text-sm" style={{ color: 'var(--muted)', lineHeight: 1.6 }}>
                All your properties in one box for easier visibility and management. Verified properties, stamp duty verification, and secure payments across Nigeria.
              </p>
            </div>
            <div>
              <h4 className="font-bold mb-4" style={{ color: 'var(--text)' }}>{copyText('discovery.forTenants')}</h4>
              <ul className="space-y-2 text-sm" style={{ color: 'var(--muted)' }}>
                <li><Link href="/listings?listingType=rent" className="hover:text-[var(--accent)]">Rent a Property</Link></li>
                <li><Link href="/listings?listingType=sale" className="hover:text-[var(--accent)]">Buy a Property</Link></li>
                <li><Link href="/listings?listingType=short_let" className="hover:text-[var(--accent)]">Short-let Stays</Link></li>
                <li><Link href="/verification" className="hover:text-[var(--accent)]">Tenant Screening</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-4" style={{ color: 'var(--text)' }}>{copyText('discovery.forLandlords')}</h4>
              <ul className="space-y-2 text-sm" style={{ color: 'var(--muted)' }}>
                <li><Link href="/dashboard/landlord" className="hover:text-[var(--accent)]">{copyText('navigation.listProperty')}</Link></li>
                <li><Link href="/verification" className="hover:text-[var(--accent)]">{copyText('navigation.propertyVerification')}</Link></li>
                <li><Link href="/dashboard/landlord/rent" className="hover:text-[var(--accent)]">{copyText('navigation.rentCollection')}</Link></li>
                <li><Link href="/agreements" className="hover:text-[var(--accent)]">{copyText('navigation.digitalAgreements')}</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-4" style={{ color: 'var(--text)' }}>{copyText('navigation.company')}</h4>
              <ul className="space-y-2 text-sm" style={{ color: 'var(--muted)' }}>
                <li><Link href="/about-us" className="hover:text-[var(--accent)]">{copyText('discovery.aboutUs')}</Link></li>
                <li><Link href="/careers" className="hover:text-[var(--accent)]">{copyText('navigation.careers')}</Link></li>
                <li><Link href="/press" className="hover:text-[var(--accent)]">{copyText('navigation.press')}</Link></li>
                <li><Link href="/contact-us" className="hover:text-[var(--accent)]">{copyText('common.contact')}</Link></li>
              </ul>
            </div>
          </div>
          <div className="border-t pt-8" style={{ borderColor: 'var(--border)' }}>
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                © 2024 PropatiBox. All rights reserved.
              </p>
              <div className="flex items-center gap-6">
                <Link href="/privacy-policy" className="text-sm hover:text-[var(--accent)]" style={{ color: 'var(--muted)' }}>{copyText('authentication.privacy')}</Link>
                <Link href="/terms-of-agreement" className="text-sm hover:text-[var(--accent)]" style={{ color: 'var(--muted)' }}>{copyText('authentication.terms')}</Link>
                <Link href="/cookies" className="text-sm hover:text-[var(--accent)]" style={{ color: 'var(--muted)' }}>{copyText('navigation.cookies')}</Link>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
    </>
  );
}
