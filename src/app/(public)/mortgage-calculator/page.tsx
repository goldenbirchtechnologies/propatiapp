import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { publicSaleForEstimate } from '@/lib/portal-context';
import { limits } from './mortgage';
import type { Metadata } from 'next';
import Image from 'next/image';
import { ArrowDown, Info } from 'lucide-react';
import { MortgageFinancingDirectory } from '@/components/financials/MortgageFinancingDirectory';
import { MortgageCalculator } from './mortgage-calculator';
import styles from './mortgage.module.css';

const image = '/images/mortgage/lagos-home.webp';
const url = '/mortgage-calculator';

export async function generateMetadata(): Promise<Metadata> {
  const copyText = await getTranslations();
  const title = copyText('publicInfo.calculator');
  const description = copyText('publicInfo.mortgage');
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      images: [{ url: image, alt: copyText('publicInfo.home') }],
    },
  };
}

export default async function MortgageCalculatorPage({
  searchParams,
}: { searchParams: Promise<{ listingId?: string | string[] }> }) {
  const copyText = await getTranslations();
  const { listingId } = await searchParams;
  const sale = listingId ? await publicSaleForEstimate(listingId).catch(() => null) : null;
  const inRange = sale && sale.price >= limits.price.min && sale.price <= limits.price.max;

  return (
    <div className="marketplace-page bg-background text-foreground">
      <div className="mx-auto max-w-[78rem] px-4 sm:px-6 lg:px-8">
        <header className={styles.hero}>
          <div className="relative z-10">
            <h1 className="font-semibold tracking-[-0.05em]">{copyText('publicInfo.calculator')}</h1>
            <p className="mt-3 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
              {copyText('propertyTools.seeHowYourDepositInterestRateAndLoanTerm')}
            </p>
            <a className={styles.jump} href="#financing-options">
              {copyText('discovery.exploreFinancingOptions')} <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
          <Image
            src={image}
            width={2172}
            height={724}
            className={styles.illustration}
            priority
            alt=""
          />
        </header>
        {listingId && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            {inRange && <strong>{sale.title}</strong>}
            {!inRange && <p role="status" className="text-sm text-muted-foreground">{copyText('portals.unavailable')}</p>}
            {sale && <Link href={`/listings/${sale.id}`} className="text-sm font-semibold text-primary hover:underline">
              {copyText('portals.returnListing')}
            </Link>}
          </div>
        )}
        <MortgageCalculator key={sale?.id ?? 'standard'} priceFromListing={inRange ? sale.price : undefined} />
        <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-muted-foreground sm:justify-center sm:text-[13px]">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {copyText('propertyTools.estimatesExcludeFeesAndInsuranceYourLenderDeterminesThe')}
          </span>
        </p>
        <MortgageFinancingDirectory />
      </div>
    </div>
  );
}
