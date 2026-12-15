import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Catalog } from '@/i18n/catalog';
import { TrendingUp, KeyRound, BedDouble, MapPin } from 'lucide-react';

type DirectoryKey = keyof Catalog['marketingDirectories'];

const dirLinks: Record<DirectoryKey, string> = {
  eyebrow: '/listings', heading: '/listings', realEstateSales: '/listings', residentialDevelopments: '/listings',
  commercialOfficeParks: '/listings', industrialLogisticsHubs: '/listings', offPlanMandates: '/listings', longTermRentals: '/listings',
  selfContainedStudios: '/listings', luxuryServicedFlats: '/listings', gatedEstateTownhouses: '/listings', corporateLeases: '/listings',
  shortletsServiced: '/listings?listingType=short_let', waterfrontStays: '/listings', businessSuites: '/listings', weekendLofts: '/listings',
  servicedPenthouses: '/listings', regionalHubs: '/listings', lagosYield: '/listings', abujaReport: '/listings', portHarcourtDesk: '/listings', legalHandbook: '/listings',
};
const directoryKeys: Record<string, DirectoryKey> = {
  'residential-developments': 'residentialDevelopments', 'commercial-office-parks': 'commercialOfficeParks', 'industrial-logistics-hubs': 'industrialLogisticsHubs', 'off-plan-mandates': 'offPlanMandates',
  'self-contained-studios': 'selfContainedStudios', 'luxury-serviced-flats': 'luxuryServicedFlats', 'gated-estate-townhouses': 'gatedEstateTownhouses', 'corporate-leases': 'corporateLeases',
  'waterfront-stays': 'waterfrontStays', 'business-suites': 'businessSuites', 'weekend-lofts': 'weekendLofts', 'serviced-penthouses': 'servicedPenthouses',
  'lagos-yield': 'lagosYield', 'abuja-report': 'abujaReport', 'port-harcourt-desk': 'portHarcourtDesk', 'legal-handbook': 'legalHandbook',
};

const directories = [
  {
    icon: TrendingUp,
    titleKey: 'realEstateSales',
    items: ['residential-developments', 'commercial-office-parks', 'industrial-logistics-hubs', 'off-plan-mandates'],
  },
  {
    icon: KeyRound,
    titleKey: 'longTermRentals',
    items: ['self-contained-studios', 'luxury-serviced-flats', 'gated-estate-townhouses', 'corporate-leases'],
  },
  {
    icon: BedDouble,
    titleKey: 'shortletsServiced',
    items: ['waterfront-stays', 'business-suites', 'weekend-lofts', 'serviced-penthouses'],
  },
  {
    icon: MapPin,
    titleKey: 'regionalHubs',
    items: ['lagos-yield', 'abuja-report', 'port-harcourt-desk', 'legal-handbook'],
  },
];

export default function DirectoriesSection() {
  const copyText = useTranslations();
  const directoryText = (key: DirectoryKey) => copyText(`marketingDirectories.${key}` as `marketingDirectories.${DirectoryKey}`);
  return (
    <section className="w-full py-20 lg:py-24 bg-[#101513]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold tracking-widest uppercase text-emerald-400">{directoryText('eyebrow')}</span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
            {directoryText('heading')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {directories.map((d) => {
            const Icon = d.icon;
            return (
              <div
                key={d.titleKey}
                className="rounded-xl p-6 flex flex-col gap-4 transition-all duration-200 hover:-translate-y-1 bg-[#171E1B] border border-white/[0.07]"
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-emerald-500/10">
                  <Icon className="h-5 w-5 text-emerald-400" />
                </div>
                <h3 className="text-base font-bold text-white">{directoryText(d.titleKey as DirectoryKey)}</h3>
                <ul className="space-y-2 text-xs text-gray-400">
                  {d.items.map((item) => (
                    <li key={item} className="hover:text-emerald-400 cursor-pointer flex items-center gap-1.5 transition-colors">
                      <span className="text-gray-500">&rsaquo;</span>
                      <Link href={dirLinks[d.titleKey as DirectoryKey] || "/listings"} className="hover:underline">{directoryText(directoryKeys[item])}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
