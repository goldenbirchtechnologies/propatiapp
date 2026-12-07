"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, MapPin, Search } from "lucide-react";
import styles from "./home.module.css";

const categories = [
  { label: "Rent", value: "rent" },
  { label: "Buy", value: "buy" },
  { label: "Short-let", value: "short-let" },
  { label: "Commercial", value: "commercial" },
] as const;
type Category = (typeof categories)[number]["value"];

const budgets: Record<Category, { value: string; label: string }[]> = {
  rent: [
    { value: "1000000", label: "Up to ₦1m" },
    { value: "3000000", label: "Up to ₦3m" },
    { value: "5000000", label: "Up to ₦5m" },
    { value: "10000000", label: "Up to ₦10m" },
  ],
  buy: [
    { value: "50000000", label: "Up to ₦50m" },
    { value: "100000000", label: "Up to ₦100m" },
    { value: "250000000", label: "Up to ₦250m" },
    { value: "500000000", label: "Up to ₦500m" },
  ],
  "short-let": [
    { value: "50000", label: "Up to ₦50k" },
    { value: "100000", label: "Up to ₦100k" },
    { value: "200000", label: "Up to ₦200k" },
    { value: "500000", label: "Up to ₦500k" },
  ],
  commercial: [
    { value: "5000000", label: "Up to ₦5m" },
    { value: "10000000", label: "Up to ₦10m" },
    { value: "50000000", label: "Up to ₦50m" },
    { value: "100000000", label: "Up to ₦100m" },
  ],
};

export default function HeroSection() {
  const router = useRouter();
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
    <section className={styles.hero} aria-labelledby="home-heading">
      <div className={styles.heroHeading}>
        <div>
          <p className={styles.kicker}>A new perspective on property</p>
          <h1 id="home-heading">
            Find your place.
            <br />
            <span>Feel at home.</span>
          </h1>
        </div>
        <div className={styles.heroIntro}>
          <p>
            Homes to rent, places to own, and stays worth extending. Find your
            next address in Nigeria.
          </p>
          <Link href="/verification" className={styles.textLink}>
            Know what you’re moving into{" "}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className={styles.heroStage}>
        <div className={styles.heroImage}>
          <Image
            src="/images/home/architecture.webp"
            alt="Contemporary home with open terraces, generous windows and a swimming pool"
            fill
            priority
            sizes="(max-width: 1360px) 100vw, 1296px"
          />
        </div>
        <form
          className={styles.searchPanel}
          onSubmit={search}
          aria-label="Find a property"
        >
          <fieldset className={styles.searchCategories}>
            <legend className={styles.srOnly}>I’m looking to</legend>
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
                <span>{item.label}</span>
              </label>
            ))}
          </fieldset>
          <div className={styles.searchFields}>
            <div className={styles.searchField}>
              <label htmlFor="home-location">
                Where would you like to live?
              </label>
              <div className={styles.fieldControl}>
                <MapPin size={18} aria-hidden="true" />
                <input
                  id="home-location"
                  name="location"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="City or neighbourhood"
                  autoComplete="address-level2"
                />
              </div>
            </div>
            <div className={styles.searchField}>
              <label htmlFor="home-property-type">Property type</label>
              <div className={styles.fieldControl}>
                <select
                  id="home-property-type"
                  name="propertyType"
                  value={propertyType}
                  onChange={(event) => setPropertyType(event.target.value)}
                >
                  <option value="">Any type</option>
                  {category === "commercial" ? (
                    <>
                      <option value="office">Office</option>
                      <option value="shop">Shop</option>
                      <option value="warehouse">Warehouse</option>
                    </>
                  ) : (
                    <>
                      <option value="apartment">Apartment</option>
                      <option value="house">House</option>
                      <option value="duplex">Duplex</option>
                      {category === "buy" && <option value="land">Land</option>}
                    </>
                  )}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            </div>
            <div className={styles.searchField}>
              <label htmlFor="home-budget">
                {category === "short-let"
                  ? "Budget per night"
                  : category === "buy"
                    ? "Purchase budget"
                    : category === "commercial"
                      ? "Maximum price"
                      : "Rental budget"}
              </label>
              <div className={styles.fieldControl}>
                <select
                  id="home-budget"
                  name="maxPrice"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                >
                  <option value="">Any budget</option>
                  {budgets[category].map((budget) => (
                    <option key={budget.value} value={budget.value}>
                      {budget.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            </div>
            <button className={styles.primaryButton} type="submit">
              <Search size={18} aria-hidden="true" /> Find a property
            </button>
          </div>
        </form>
      </div>
      <div className={styles.quickLocations}>
        <span>Start somewhere you love</span>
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
