import type { Metadata } from 'next';
import Image from 'next/image';
import { ArrowDown, Info } from 'lucide-react';
import { MortgageFinancingDirectory } from '@/components/financials/MortgageFinancingDirectory';
import { MortgageCalculator } from './mortgage-calculator';
import styles from './mortgage.module.css';

const title = 'Mortgage calculator';
const description = 'Estimate your monthly payments and compare home financing options in Nigeria.';
const image = '/images/mortgage/lagos-home.webp';
const url = '/mortgage-calculator';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: {
    title,
    description,
    url,
    images: [{ url: image, alt: 'A modern home near the Lekki–Ikoyi Link Bridge in Lagos' }],
  },
};

export default function MortgageCalculatorPage() {
  return (
    <div className="marketplace-page bg-background text-foreground">
      <div className="mx-auto max-w-[78rem] px-4 sm:px-6 lg:px-8">
        <header className={styles.hero}>
          <div className="relative z-10">
            <h1 className="font-semibold tracking-[-0.05em]">{title}</h1>
            <p className="mt-3 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
              See how your deposit, interest rate and loan term affect the cost of buying a home in
              Nigeria.
            </p>
            <a className={styles.jump} href="#financing-options">
              Explore financing options <ArrowDown size={16} aria-hidden="true" />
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
            Estimates exclude fees and insurance. Your lender determines the final rate, terms and
            eligibility.
          </span>
        </p>
        <MortgageFinancingDirectory />
      </div>
    </div>
  );
}
