import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Catalog } from '@/i18n/catalog';
import { Building2, Gavel, Hotel, Network } from 'lucide-react';

type ModuleKey = keyof Catalog['marketingModules'];
type Module = {
  icon: typeof Building2;
  titleKey: ModuleKey;
  descriptionKey: ModuleKey;
  features: string[];
  linkKey: ModuleKey;
  href: string;
};

const featureKeys: Record<string, ModuleKey> = {
  'rent-records': 'rentRecords', receipts: 'receipts', maintenance: 'maintenance',
  'agreement-templates': 'agreementTemplates', 'digital-signing': 'digitalSigning', 'renewal-reminders': 'renewalReminders',
  availability: 'availability', 'guest-details': 'guestDetails', pricing: 'pricing',
  'client-enquiries': 'clientEnquiries', 'deal-records': 'dealRecords', 'profile-verification': 'profileVerification',
};

const modules: Module[] = [
  {
    icon: Building2,
    titleKey: 'propertyManagement',
    descriptionKey: 'propertyManagementDescription',
    features: [
      'rent-records', 'receipts', 'maintenance',
    ],
    linkKey: 'exploreOs',
  href: '/dashboard/landlord',
  },
  {
    icon: Gavel,
    titleKey: 'rentalAgreements',
    descriptionKey: 'rentalAgreementsDescription',
    features: [
      'agreement-templates', 'digital-signing', 'renewal-reminders',
    ],
    linkKey: 'viewLeaseTools',
  href: '/agreements',
  },
  {
    icon: Hotel,
    titleKey: 'shortlets',
    descriptionKey: 'shortletsDescription',
    features: [
      'availability', 'guest-details', 'pricing',
    ],
    linkKey: 'discoverShortlet',
  href: '/listings?listingType=short_let',
  },
  {
    icon: Network,
    titleKey: 'agentsBrokers',
    descriptionKey: 'agentsBrokersDescription',
    features: [
      'client-enquiries', 'deal-records', 'profile-verification',
    ],
    linkKey: 'joinSyndication',
  href: '/find-agent',
  },
];

export default function ModulesSection() {
  const copyText = useTranslations();
  const marketingText = (key: ModuleKey) => copyText(`marketingModules.${key}` as `marketingModules.${ModuleKey}`);
  return (
    <section className="w-full py-20 lg:py-24 bg-[#101513]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-12">
        <div className="flex flex-col gap-3 max-w-2xl">
          <span className="text-xs font-semibold tracking-widest uppercase text-emerald-400">{copyText('marketingModules.eyebrow')}</span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
            {copyText('marketingModules.heading')}
          </h2>
          <p className="text-sm sm:text-base text-gray-400">
            {copyText('marketingModules.description')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.titleKey}
                className="rounded-xl p-6 sm:p-8 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 bg-[#171E1B] border border-white/[0.07]"
              >
                <div className="flex flex-col gap-4">
                  <div className="w-12 h-12 rounded-lg flex items-center justify-center bg-emerald-500/10">
                    <Icon className="h-6 w-6 text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-bold text-white">{marketingText(mod.titleKey)}</h3>
                  <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">{marketingText(mod.descriptionKey)}</p>
                  <ul className="space-y-2.5 pt-2">
                    {mod.features.map((key) => (
                      <li key={key} className="flex items-center gap-2.5 text-xs text-white/90">
                        <span className="text-emerald-400">&#10003;</span>
                        <span>{marketingText(featureKeys[key])}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pt-6 mt-6 border-t border-white/[0.06]">
                  <Link className="inline-flex items-center text-xs font-semibold text-emerald-400 hover:underline gap-1" href={mod.href}>
                    {marketingText(mod.linkKey)}
                    <span className="text-[16px]">&rarr;</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
