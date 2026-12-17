"use client";

import { useTranslations } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { useEntrance } from '@/hooks/useEntrance';
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, MapPin, Search, ShieldCheck } from "lucide-react";
import styles from "./home.module.css";
import MaskedHeading from "@/components/ui/masked-heading";
import RotatingText from "@/components/ui/rotating-text";
import SpecularButton from "@/components/ui/specular-button";

const categories = [
  { label: "Rent", value: "rent" },
  { label: "Buy", value: "buy" },
  { label: "Short-let", value: "short-let" },
  { label: "Commercial", value: "commercial" },
] as const;
type Category = (typeof categories)[number]["value"];

const budgets: Record<Category, { value: string; label: string }[]> = {
  rent: [
    { value: "1000000", label: "₦1m" },
    { value: "3000000", label: "₦3m" },
    { value: "5000000", label: "₦5m" },
    { value: "10000000", label: "₦10m" },
  ],
  buy: [
    { value: "50000000", label: "₦50m" },
    { value: "100000000", label: "₦100m" },
    { value: "250000000", label: "₦250m" },
    { value: "500000000", label: "₦500m" },
  ],
  "short-let": [
    { value: "50000", label: "₦50k" },
    { value: "100000", label: "₦100k" },
    { value: "200000", label: "₦200k" },
    { value: "500000", label: "₦500k" },
  ],
  commercial: [
    { value: "5000000", label: "₦5m" },
    { value: "10000000", label: "₦10m" },
    { value: "50000000", label: "₦50m" },
    { value: "100000000", label: "₦100m" },
  ],
};

export default function HeroSection() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();

  const router = useRouter();
  const heroRef = useEntrance<HTMLElement>('hero');
  const [category, setCategory] = useState<Category>("rent");
  const [location, setLocation] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (location.trim()) params.set("location", location.trim());
    if (propertyType) params.set("propertyType", propertyType);
    if (maxPrice) params.set("maxPrice", maxPrice);
    router.push(`/properties/${category}${params.size ? `?${params}` : ""}`);
  }

  return (
    <section ref={heroRef} className={styles.hero} aria-labelledby="home-heading">
      <div className={styles.heroHeading}>
        <div>
          <div className={styles.heroKicker} data-hero-reveal>
            <p className={styles.kicker}>{copyText('public.aNewPerspectiveOnProperty')}</p>
            <RotatingText
              texts={[
                copyText('public.verifiedHomes'),
                copyText('public.clearerAgreements'),
                copyText('public.saferMoves'),
              ]}
              effect="slide"
              direction="up"
              rotationInterval={3000}
              staggerDuration={0.02}
              staggerFrom="last"
              pauseOnHover
              mainClassName={styles.rotatingKicker}
            />
          </div>
          <MaskedHeading
            id="home-heading"
            className={styles.heroMaskedHeading}
            text={`${copyText('public.findYourPlace')} ${copyText('public.feelAtHome')}`}
            mediaType="image"
            src="/images/home/architecture.webp"
            fillScale={1.2}
            tint="var(--home-accent)"
            brightness={1.08}
            saturation={1.12}
            parallax={18}
            drift={8}
            reveal="rise"
            trigger="view"
            spotlight
            spotlightRadius={180}
            outline
            outlineColor="var(--home-ink)"
            outlineWidth={0.7}
            align="left"
            weight={600}
            tracking={-0.04}
            lineHeight={1.03}
            textScale={0.115}
            data-hero-reveal
          />
        </div>
        <div className={styles.heroIntro}>
          <p data-hero-reveal>
            {copyText('public.homesToRentPlacesToOwnAndStaysWorthExtendingFindYour')}
          </p>
          <Link href="/verification" className={`${styles.textLink} ${styles.verificationBadge}`} data-hero-reveal>
            <ShieldCheck size={16} aria-hidden="true" />
            {copyText('public.knowWhatYouReMovingInto')}{" "}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className={styles.heroStage}>
        <div className={styles.heroImage}>
          <Image
            src="/images/home/architecture.webp"
            alt={copyText('home.heroPhoto')}
            fill
            priority
            sizes="(max-width: 1360px) 100vw, 1296px"
          />
        </div>
        <form
          className={styles.searchPanel}
          data-hero-reveal
          onSubmit={search}
          aria-label={copyText('public.findAProperty')}
        >
          <fieldset className={styles.searchCategories}>
            <legend className={styles.srOnly}>{copyText('public.iMLookingTo')}</legend>
            {categories.map((item) => (
              <label
                key={item.value}
                className={
                  category === item.value ? styles.categorySelected : undefined
                }
              >
                <input
                  type="radio"
                  name="category"
                  value={item.value}
                  checked={category === item.value}
                  onChange={() => {
                    setCategory(item.value);
                    setMaxPrice("");
                    setPropertyType("");
                  }}
                />
                <span>{localLabel(item.label)}</span>
              </label>
            ))}
          </fieldset>
          <div className={styles.searchFields}>
            <div className={styles.searchField}>
              <label htmlFor="home-location">
                {copyText('public.whereWouldYouLikeToLive')}
              </label>
              <div className={styles.fieldControl}>
                <MapPin size={18} aria-hidden="true" />
                <input
                  id="home-location"
                  name="location"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder={copyText('public.cityOrNeighbourhood')}
                  autoComplete="address-level2"
                />
              </div>
            </div>
            <div className={styles.searchField}>
              <label htmlFor="home-property-type">{copyText('common.propertyType')}</label>
              <div className={styles.fieldControl}>
                <select
                  id="home-property-type"
                  name="propertyType"
                  value={propertyType}
                  onChange={(event) => setPropertyType(event.target.value)}
                >
                  <option value="">{copyText('public.anyType')}</option>
                  {category === "commercial" ? (
                    <>
                      <option value="office">{copyText('public.office')}</option>
                      <option value="shop">{copyText('public.shop')}</option>
                      <option value="warehouse">{copyText('public.warehouse')}</option>
                    </>
                  ) : (
                    <>
                      <option value="apartment">{copyText('common.apartment')}</option>
                      <option value="house">{copyText('common.house')}</option>
                      <option value="duplex">{copyText('public.duplex')}</option>
                      {category === "buy" && <option value="land">{copyText('navigation.land')}</option>}
                    </>
                  )}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            </div>
            <div className={styles.searchField}>
              <label htmlFor="home-budget">
                {category === "short-let"
                  ? copyText('public.budgetPerNight')
                  : category === "buy"
                    ? copyText('public.purchaseBudget')
                    : category === "commercial"
                      ? copyText('public.maximumPrice')
                      : copyText('public.rentalBudget')}
              </label>
              <div className={styles.fieldControl}>
                <select
                  id="home-budget"
                  name="maxPrice"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                >
                  <option value="">{copyText('public.anyBudget')}</option>
                  {budgets[category].map((budget) => (
                    <option key={budget.value} value={budget.value}>
                      {copyText('public.upTo', {amount: budget.label})}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            </div>
            <SpecularButton className={styles.primaryButton} type="submit" size="md">
              <Search size={18} aria-hidden="true" /> {copyText('public.findAProperty')}
            </SpecularButton>
          </div>
        </form>
      </div>
      <div className={styles.quickLocations} data-hero-reveal>
        <span>{copyText('public.startSomewhereYouLove')}</span>
        {["Lagos", "Abuja", "Port Harcourt"].map((city) => (
          <Link
            key={city}
            href={`/properties?location=${encodeURIComponent(city)}`}
          >
            {city} <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}
