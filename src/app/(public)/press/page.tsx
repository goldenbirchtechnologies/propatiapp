import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';
import type { Metadata } from 'next';
import Image from 'next/image';
import { ArrowUpRight, ChevronDown, Download, Mail } from 'lucide-react';
import { CopyOverview } from './copy-overview';

const illustration = '/images/press/lagos-waterfront.webp';
const pressEmail = 'press@propati.ng';
const contact = `mailto:${pressEmail}?subject=Press%20enquiry`;

export async function generateMetadata(): Promise<Metadata> {
  const copyText = await getTranslations();
  const description = copyText('publicInfo.press');
  return {
    title: copyText('discovery.newsroom'),
    description,
    alternates: { canonical: '/press' },
    openGraph: {
      title: copyText('discovery.propatiboxNewsroom'),
      description,
      url: '/press',
      images: [{ url: illustration, alt: copyText('publicInfo.bridge') }],
    },
    twitter: {
      card: 'summary_large_image',
      title: copyText('discovery.propatiboxNewsroom'),
      description,
      images: [illustration],
    },
  };
}

const container = 'mx-auto w-full max-w-[1264px] px-5 sm:px-8 lg:px-12';
const heading = 'text-[1.4rem] font-semibold leading-tight tracking-[-0.04em] min-[360px]:text-[1.65rem] sm:text-3xl';

export default function PressPage() {
  const copyText = useTranslations();
  const overview = [
    copyText('discovery.propatiboxIsANigerianPropertyMarketplaceFoundedInLagos'),
    copyText('marketing.pressChecks'),
    copyText('marketing.pressPay'),
  ];
  const logos = [
    { label: copyText('discovery.lightBackground'), src: '/brand/propatibox-minimalist-vector-logo-2k-20261011112311.svg', className: 'bg-white p-10' },
    { label: copyText('discovery.darkBackground'), src: '/brand/propatibox-minimalist-vector-logo-2k-20261011112311.svg', className: 'bg-[#07150f] p-10 invert' },
  ];

  return (
    <div className="bg-card text-foreground [&_:focus-visible]:outline-primary [&_:focus-visible]:outline-offset-4">
      <section className="relative isolate overflow-hidden border-b border-border bg-[#f4f8f2] dark:bg-[#0b201b]">
        <div className={container}>
          <div className="pt-10 sm:pt-14 md:w-[49%] md:pb-16 lg:pb-20 lg:pt-16">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.17em] text-primary">
              <span aria-hidden="true" className="h-px w-8 bg-current" />
              {copyText('discovery.pressMedia')}
            </p>
            <h1 className="mt-4 font-serif text-[clamp(3.25rem,15.5vw,5rem)] font-normal leading-none tracking-[-0.04em] text-[#102e25] dark:text-[#eefaf2] md:text-[clamp(4rem,7.6vw,6.5rem)]">
              {copyText('discovery.newsroom')}
            </h1>
            <p className="mt-5 max-w-[25rem] text-pretty text-base leading-relaxed text-[#41564f] dark:text-[#c1d6cd] lg:text-lg">
              {copyText('publicInfo.press')}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold min-[375px]:gap-x-5 min-[375px]:text-sm sm:gap-x-7">
              <a
                href="/brand/propatibox-press-kit.zip"
                download
                className="pressable inline-flex min-h-12 items-center justify-center gap-2 rounded bg-primary px-3 text-primary-foreground hover:bg-[#005638] hover:text-primary-foreground min-[375px]:px-4 sm:px-5 dark:hover:bg-[#79edb8]"
              >
                <Download className="size-[1.125rem]" aria-hidden="true" />
                {copyText('discovery.downloadPressKit')}<span className="sr-only"> (ZIP)</span>
              </a>
              <a
                href={contact}
                className="group inline-flex min-h-11 items-center gap-1.5 rounded-sm text-primary hover:underline hover:underline-offset-4"
              >
                {copyText('discovery.contactPress')}
                <ArrowUpRight className="size-[1.125rem] motion-safe:transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
        <Image
          src={illustration}
          width={1942}
          height={809}
          priority
          alt=""
          className="mt-5 block w-full mix-blend-multiply brightness-[1.025] md:absolute md:bottom-0 md:right-0 md:-z-10 md:mt-0 md:w-[60%] md:[mask-image:linear-gradient(to_right,transparent,black_19%)] lg:w-[min(64%,62rem)] dark:opacity-80 dark:mix-blend-screen dark:hue-rotate-180 dark:invert"
        />
      </section>

      <div className={container}>
        <div className="grid gap-10 py-10 sm:py-14 lg:grid-cols-[1.08fr_1fr] lg:gap-[8%] lg:py-16">
          <section aria-labelledby="overview-title">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h2 id="overview-title" className={heading}>{copyText('navigation.aboutPropatibox')}</h2>
              <CopyOverview text={overview.join('\n\n')} />
            </div>
            <div className="mt-5 max-w-[66ch] space-y-4 text-pretty text-base leading-7 text-[#46524e] dark:text-zinc-300">
              {overview.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </section>

          <section aria-labelledby="assets-title" className="border-t border-border pt-9 lg:border-0 lg:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h2 id="assets-title" className={heading}>{copyText('discovery.brandAssets')}</h2>
              <a
                href="/brand/propatibox-minimalist-vector-logo-2k-20261011112311.svg"
                download
                className="inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-semibold text-primary hover:underline hover:underline-offset-4"
              >
                <Download className="size-4" aria-hidden="true" />
                {copyText('discovery.downloadSVG')}
              </a>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4">
              {logos.map(({ label, src, className }) => (
                <a
                  key={src}
                  href={src}
                  download
                  aria-label={copyText('marketing.download', { value: label.toLowerCase() })}
                  className="group overflow-hidden rounded-md border border-border text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <Image src={src} width={900} height={900} alt="" className={`w-full ${className}`} />
                  <span className="flex items-center justify-between gap-1 border-t border-border px-3 py-3 sm:px-4">
                    <span className="text-xs font-semibold sm:text-sm">
                      {label}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">PNG</span>
                    </span>
                    <Download className="size-[1.125rem] shrink-0 text-primary motion-safe:transition-transform group-hover:translate-y-0.5" aria-hidden="true" />
                  </span>
                </a>
              ))}
            </div>
            <details className="group mt-4 border-b border-border open:scroll-mt-24">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold transition-colors hover:text-primary [&::-webkit-details-marker]:hidden">
                {copyText('discovery.brandGuidelines')}
                <ChevronDown className="size-[1.125rem] motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="list-disc space-y-2 pb-5 pl-5 text-sm leading-6 text-muted-foreground marker:text-primary">
                <li>{copyText('discovery.writePropatiBoxAsOneWordWithACapitalP')}</li>
                <li>{copyText('discovery.keepTheOriginalColoursAndProportionsOfTheLogo')}</li>
                <li>{copyText('discovery.leaveAtLeastTheHeightOfThePClear')}</li>
              </ul>
            </details>
          </section>
        </div>

        <section className="flex flex-col items-start justify-between gap-5 border-t border-border pb-14 pt-10 md:flex-row md:items-center md:gap-12 lg:pb-20 lg:pt-12">
          <div className="max-w-xl">
            <h2 className={heading}>{copyText('discovery.mediaEnquiries')}</h2>
            <p className="mt-3 text-pretty text-base leading-7 text-[#46524e] dark:text-zinc-300">
              {copyText('marketing.pressContact')}
            </p>
          </div>
          <a
            href={contact}
            className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-sm text-lg font-semibold tracking-tight text-primary hover:underline hover:underline-offset-4 sm:text-xl"
          >
            <Mail className="size-5" aria-hidden="true" />
            {pressEmail}
            <ArrowUpRight className="size-5" aria-hidden="true" />
          </a>
        </section>
      </div>
    </div>
  );
}
