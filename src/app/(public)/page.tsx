import { getTranslations } from 'next-intl/server';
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

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {title: t('public.findYourPlaceInNigeria'), description: t('home.intro')};
}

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
