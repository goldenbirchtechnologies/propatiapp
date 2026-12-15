"use client";

import { useTranslations, useLocale } from 'next-intl';
import { useStaticLabel } from '@/i18n/labels';
import { ListingArticle } from '@/components/listings/ListingArticle';
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ArrowUpRight,
  Bath,
  BedDouble,
  Building2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import styles from "./home.module.css";

interface Listing {
  id: string;
  title: string;
  area: string;
  state: string;
  address: string;
  price: number | string;
  pricePeriod: string;
  listingType: string;
  bedrooms: number;
  bathrooms: number;
  sizeSqm: number | null;
  coverImage: string | null;
  verificationTier: string;
}

const filters = [
  { label: "All properties", value: "" },
  { label: "For rent", value: "rent" },
  { label: "For sale", value: "sale" },
  { label: "Short stays", value: "short_let" },
];
const tierLabels: Record<string, string> = {
  verified: "Verified",
  inspected: "Inspected",
  certified: "Certified",
};
const periods: Record<string, string> = {
  year: "/ year",
  yearly: "/ year",
  month: "/ month",
  monthly: "/ month",
  night: "/ night",
  nightly: "/ night",
  day: "/ day",
  daily: "/ day",
  week: "/ week",
  weekly: "/ week",
  total: "",
  outright: "",
};

function PropertyImage({ listing }: { listing: Listing }) {
  const copyText = useTranslations();

  const [failed, setFailed] = useState(false);
  return (
    <div className={styles.propertyImage} data-listing-photo>
      {listing.coverImage && !failed ? (
        <Image
          src={listing.coverImage}
          alt={listing.title}
          fill
          sizes="(max-width: 600px) 90vw, (max-width: 1000px) 45vw, 410px"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className={styles.noPhoto}>
          <Building2 size={32} aria-hidden="true" />
          <span>{copyText('public.photographyComingSoon')}</span>
        </div>
      )}
    </div>
  );
}

export default function PropertiesSection() {
  const copyText = useTranslations();
  const localLabel = useStaticLabel();
  const regionTag = useLocale() + '-NG';

  const [filter, setFilter] = useState("");
  const [listings, setListings] = useState<Listing[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    const timeout = window.setTimeout(() => {
      controller.abort();
      setStatus("error");
    }, 20000);
    const params = new URLSearchParams({ limit: "3", sortBy: "newest" });
    if (filter) params.set("listingType", filter);
    fetch(`/api/listings?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Listings unavailable");
        const data = await response.json();
        if (!Array.isArray(data.listings))
          throw new Error("Invalid listings response");
        return data.listings as Listing[];
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setListings(data);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [filter, attempt]);

  return (
    <section className={styles.section} aria-labelledby="latest-heading">
      <div className={styles.sectionHeading}>
        <h2 id="latest-heading">{copyText('public.discoverYourNextAddress')}</h2>
        <p>{copyText('public.exploreTheLatestPlacesOnPropatibox')}</p>
      </div>
      <div className={styles.propertyToolbar}>
        <div
          className={styles.propertyFilters}
          role="group"
          aria-label={copyText('public.filterLatestProperties')}
        >
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => {
                if (filter !== item.value) {
                  setStatus("loading");
                  setFilter(item.value);
                }
              }}
            >
              {localLabel(item.label)}
            </button>
          ))}
        </div>
        <Link className={styles.textLink} href="/properties">
          {copyText('public.viewAllProperties')} <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div aria-live="polite" aria-busy={status === "loading"}>
        {status === "loading" ? (
          <div className={styles.propertyGrid} role="status">
            <span className={styles.srOnly}>{copyText('public.loadingProperties')}</span>
            {[0, 1, 2].map((key) => (
              <div key={key} className={styles.skeleton} aria-hidden="true">
                <div />
                <span />
                <span />
              </div>
            ))}
          </div>
        ) : status === "error" ? (
          <div className={styles.listingNotice}>
            <Building2 size={28} aria-hidden="true" />
            <div>
              <h3>{copyText('public.weCouldnTLoadTheLatestProperties')}</h3>
              <p>{copyText('public.pleaseTryAgainOrContinueToTheMarketplace')}</p>
            </div>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
            >
              {copyText('common.tryAgain')} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        ) : listings.length === 0 ? (
          <div className={styles.listingNotice}>
            <Building2 size={28} aria-hidden="true" />
            <div>
              <h3>
                {filter
                  ? copyText('public.noPropertiesInThisCategoryYet')
                  : copyText('public.yourNextPlaceCouldBeOnItsWay')}
              </h3>
              <p>
                {filter
                  ? copyText('public.tryAnotherCategoryToExploreMoreProperties')
                  : copyText('about.explore')}
              </p>
            </div>
            <Link
              href={filter ? "/properties" : "/find-agent"}
              className={styles.secondaryButton}
            >
              {filter ? copyText('public.exploreProperties') : copyText('navigation.findAnAgent')}{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className={styles.propertyGrid}>
            {listings.map((listing) => {
              const tier = tierLabels[listing.verificationTier];
              const price = Number(listing.price);
              const period =
                listing.listingType === "sale"
                  ? ""
                  : (periods[listing.pricePeriod] ??
                    (listing.pricePeriod
                      ? `/ ${listing.pricePeriod.replaceAll("_", " ")}`
                      : ""));
              return (
                <ListingArticle key={listing.id} className={styles.propertyCard}>
                  <Link
                    href={`/listings/${listing.id}`}
                    className={styles.propertyCardLink}
                  >
                    <PropertyImage listing={listing} />
                    <div className={styles.propertyMeta} data-listing-details>
                      <span>
                        {listing.listingType === "sale"
                          ? copyText('public.forSale')
                          : listing.listingType === "short_let"
                            ? copyText('public.shortStay')
                            : listing.listingType === "commercial"
                              ? copyText('navigation.commercial')
                              : copyText('public.forRent')}
                      </span>
                      {tier && (
                        <span className={styles.verified}>
                          <ShieldCheck size={14} aria-hidden="true" />
                          {tier}
                        </span>
                      )}
                    </div>
                    <h3>{listing.title}</h3>
                    <p className={styles.propertyLocation}>
                      <MapPin size={14} aria-hidden="true" />
                      {[listing.area, listing.state]
                        .filter(Boolean)
                        .join(", ") ||
                        listing.address ||
                        copyText('public.locationOnRequest')}
                    </p>
                    <div className={styles.propertySpecs}>
                      {listing.bedrooms > 0 && (
                        <span>
                          <BedDouble size={16} aria-hidden="true" />
                          {listing.bedrooms} beds
                        </span>
                      )}
                      {listing.bathrooms > 0 && (
                        <span>
                          <Bath size={16} aria-hidden="true" />
                          {listing.bathrooms} baths
                        </span>
                      )}
                      {Number(listing.sizeSqm) > 0 && (
                        <span>
                          {Number(listing.sizeSqm).toLocaleString(regionTag)} m²
                        </span>
                      )}
                    </div>
                    <div className={styles.propertyBottom}>
                      <p>
                        {Number.isFinite(price) && price > 0
                          ? new Intl.NumberFormat(regionTag, {
                              style: "currency",
                              currency: "NGN",
                              maximumFractionDigits: 0,
                            }).format(price)
                          : copyText('public.priceOnRequest')}
                        <span>
                          {" "}
                          {Number.isFinite(price) && price > 0 ? period : ""}
                        </span>
                      </p>
                      <span className={styles.roundArrow}>
                        <ArrowUpRight size={19} aria-hidden="true" />
                        <span className={styles.srOnly}>{copyText('public.viewProperty')}</span>
                      </span>
                    </div>
                  </Link>
                </ListingArticle>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
