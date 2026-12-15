import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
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

export default function MortgageCalculatorPage() {
  const copyText = useTranslations();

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
        <MortgageCalculator />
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
