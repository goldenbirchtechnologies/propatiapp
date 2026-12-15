import { useTranslations } from 'next-intl';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StampDutyCalculator } from './stamp-duty-calculator';

const photo = '/images/agreements/tenancy-agreement.webp';
const title = 'Tenancy agreements and stamp duty';
const description =
  'Review the steps in a Nigerian tenancy agreement, estimate residential stamp duty and see a sample certificate.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/agreements' },
  openGraph: { title, description, url: '/agreements', images: [photo] },
  twitter: { card: 'summary_large_image', title, description, images: [photo] },
};

const steps = [
  {
    title: 'Prepare the draft',
    description: 'The landlord adds the property, tenant details, rent and tenancy dates to the agreement.',
  },
  {
    title: 'Review the terms',
    description: 'Both parties check the deposit, payment schedule and clauses, then agree on any changes.',
  },
  {
    title: 'Track signatures',
    description: 'Check who has signed and when. Tenants can review the document online and arrange signing with the landlord.',
  },
  {
    title: 'Keep the stamped copy',
    description: 'If duty is due, use the payment reference to pay through Remita. Keep the certificate with the signed agreement.',
  },
];

const container = 'mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12';
const textLink = 'inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:text-primary hover:underline';

export default function AgreementsPage() {
  const copyText = useTranslations();

  return (
    <div className="marketplace-page bg-card text-foreground [&_:focus-visible]:outline-primary [&_:focus-visible]:outline-offset-4">
      <section
        aria-labelledby="agreements-title"
        className={`${container} grid items-center gap-8 pb-10 pt-9 sm:py-12 md:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16`}
      >
        <div>
          <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            <span aria-hidden="true" className="h-px w-8 bg-current" />
            Renting in Nigeria
          </p>
          <h1
            id="agreements-title"
            className="mt-5 text-[clamp(1.75rem,9vw,3.5rem)] font-semibold leading-[1.07] tracking-[-0.048em] text-foreground md:text-[clamp(2rem,4.35vw,3.5rem)]"
          >
            Tenancy agreements,{' '}
            <span className="block text-primary">from draft to stamp.</span>
          </h1>
          <p className="mt-5 max-w-[29rem] text-pretty text-base leading-relaxed text-muted-foreground lg:text-lg lg:leading-relaxed">
            Review your rental terms, track signatures and estimate stamp duty before you move in.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 max-[359px]:gap-x-3 sm:gap-x-8">
            <Button
              asChild
              size="lg"
              className="h-12 gap-3 px-4 font-semibold hover:bg-[var(--market-accent-strong)] hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 max-[359px]:gap-1.5 max-[359px]:px-3 sm:px-5"
            >
              <Link href="/agreements/mine" prefetch={false}>
                {copyText('navigation.myAgreements')} <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <a href="#how-it-works" className={textLink}>
              {copyText('navigation.howItWorks')} <ArrowDown className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
        <Image
          src={photo}
          alt=""
          width={1536}
          height={1024}
          priority
          className="aspect-[1.75] w-full rounded-md object-cover sm:aspect-[2] md:aspect-auto md:h-full md:min-h-72 lg:aspect-[1.55]"
        />
      </section>

      <div className="bg-background">
        <div className={container}>
          <StampDutyCalculator />
        </div>
      </div>

      <section
        id="how-it-works"
        aria-labelledby="steps-title"
        className={`${container} scroll-mt-[4.5rem] py-12 lg:py-20`}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <h2 id="steps-title" className="text-3xl font-semibold tracking-[-0.035em] max-[359px]:text-[1.625rem] lg:text-4xl">
            How agreements work
          </h2>
          <Link href="/how-it-works" className={textLink}>
            Explore the rental process <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <ol className="mt-7 grid gap-7 sm:grid-cols-2 lg:mt-10 lg:grid-cols-4 lg:gap-8">
          {steps.map((step, index) => (
            <li key={step.title} className="grid grid-cols-[auto_1fr] gap-x-4 sm:block">
              <div className="row-span-2 flex items-start gap-4 sm:mb-5 sm:items-center">
                <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-[var(--market-pill)] text-sm font-semibold text-primary">
                  {index + 1}
                </span>
                <span aria-hidden="true" className="hidden h-px flex-1 bg-border sm:block" />
              </div>
              <h3 className="text-lg font-semibold tracking-tight">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border pt-7 lg:mt-14">
          <p className="max-w-lg text-pretty text-sm leading-6 text-muted-foreground">
            Your rent schedule follows your tenancy dates. If you pay through escrow, PropatiBox holds the rent until you confirm handover.
          </p>
          <div className="flex flex-wrap items-center gap-x-7">
            <Link href="/properties/rent" className={textLink}>
              {copyText('discovery.browseRentals')} <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="/verification" className={textLink}>
              {copyText('navigation.howVerificationWorks')} <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
