"use client";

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
  const [failed, setFailed] = useState(false);
  return (
    <div className={styles.propertyImage}>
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
          <span>Photography coming soon</span>
        </div>
      )}
    </div>
  );
}

export default function PropertiesSection() {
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
        <h2 id="latest-heading">Discover your next address.</h2>
        <p>Explore the latest places on PropatiBox.</p>
      </div>
      <div className={styles.propertyToolbar}>
        <div
          className={styles.propertyFilters}
          role="group"
          aria-label="Filter latest properties"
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
              {item.label}
            </button>
          ))}
        </div>
        <Link className={styles.textLink} href="/properties">
          View all properties <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div aria-live="polite" aria-busy={status === "loading"}>
        {status === "loading" ? (
          <div className={styles.propertyGrid} role="status">
            <span className={styles.srOnly}>Loading properties</span>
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
              <h3>We couldn’t load the latest properties.</h3>
              <p>Please try again, or continue to the marketplace.</p>
            </div>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Try again <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        ) : listings.length === 0 ? (
          <div className={styles.listingNotice}>
            <Building2 size={28} aria-hidden="true" />
            <div>
              <h3>
                {filter
                  ? "No properties in this category yet."
                  : "Your next place could be on its way."}
              </h3>
              <p>
                {filter
                  ? "Try another category to explore more properties."
                  : "Explore the marketplace or speak with an agent about what you’re looking for."}
              </p>
            </div>
            <Link
              href={filter ? "/properties" : "/find-agent"}
              className={styles.secondaryButton}
            >
              {filter ? "Explore properties" : "Find an agent"}{" "}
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
                <article key={listing.id} className={styles.propertyCard}>
                  <Link
                    href={`/listings/${listing.id}`}
                    className={styles.propertyCardLink}
                  >
                    <PropertyImage listing={listing} />
                    <div className={styles.propertyMeta}>
                      <span>
                        {listing.listingType === "sale"
                          ? "For sale"
                          : listing.listingType === "short_let"
                            ? "Short stay"
                            : listing.listingType === "commercial"
                              ? "Commercial"
                              : "For rent"}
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
                        "Location on request"}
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
                          {Number(listing.sizeSqm).toLocaleString("en-NG")} m²
                        </span>
                      )}
                    </div>
                    <div className={styles.propertyBottom}>
                      <p>
                        {Number.isFinite(price) && price > 0
                          ? new Intl.NumberFormat("en-NG", {
                              style: "currency",
                              currency: "NGN",
                              maximumFractionDigits: 0,
                            }).format(price)
                          : "Price on request"}
                        <span>
                          {" "}
                          {Number.isFinite(price) && price > 0 ? period : ""}
                        </span>
                      </p>
                      <span className={styles.roundArrow}>
                        <ArrowUpRight size={19} aria-hidden="true" />
                        <span className={styles.srOnly}>View property</span>
                      </span>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
