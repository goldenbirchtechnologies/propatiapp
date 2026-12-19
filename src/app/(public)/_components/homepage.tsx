'use client';

import { useState } from 'react';
import { MotionConfig } from 'motion/react';
import { usePublicSession } from '@/hooks/usePublicSession';
import { useCompareListings } from '@/hooks/useCompareListings';
import HeroSection, { type Role } from './hero-section';
import DecisionTools from './decision-tools';
import PropertiesSection from './properties-section';
import { RepairStory, Services, Join } from './home-sections';
import styles from './home.module.css';

export type Selection = ReturnType<typeof useCompareListings>;

export default function Homepage() {
  const [role, setRole] = useState<Role>();
  const [location, setLocation] = useState('');
  const { isSignedIn } = usePublicSession();
  const compare = useCompareListings();

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.home}>
        <div className={styles.container}>
          <HeroSection role={role} onChoose={setRole} signedIn={!!isSignedIn} />
          <DecisionTools location={location} compare={compare} signedIn={!!isSignedIn} />
          <PropertiesSection
            location={location}
            onLocation={setLocation}
            compare={compare}
            signedIn={!!isSignedIn}
          />
        </div>
        <RepairStory />
        <div className={styles.container}>
          <Services signedIn={!!isSignedIn} />
          <Join role={role} signedIn={!!isSignedIn} />
        </div>
      </div>
    </MotionConfig>
  );
}
