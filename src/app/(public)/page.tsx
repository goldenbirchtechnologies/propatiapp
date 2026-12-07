import type { Metadata } from "next";
import HeroSection from "./_components/hero-section";
import PropertiesSection from "./_components/properties-section";
import {
  FAQSection,
  JourneySection,
  OwnersSection,
  TrustSection,
} from "./_components/home-sections";
import styles from "./_components/home.module.css";

export const metadata: Metadata = {
  title: "Find your place in Nigeria",
  description:
    "Find homes to rent, properties to buy and short stays in Nigeria. Review listing details, explore verification information and connect with owners and agents.",
};

export default function HomePage() {
  return (
    <div className={styles.home}>
      <div className={styles.container}>
        <HeroSection />
        <PropertiesSection />
        <TrustSection />
        <JourneySection />
        <OwnersSection />
        <FAQSection />
      </div>
    </div>
  );
}
