import { useTranslations } from 'next-intl';
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Plus } from "lucide-react";
import styles from "./home.module.css";

export function TrustSection() {
  const copyText = useTranslations();

  return (
    <section className={styles.trustSection} aria-labelledby="trust-heading">
      <div className={styles.trustImage}>
        <Image
          src="/images/home/interior.webp"
          alt={copyText('home.livingRoom')}
          fill
          sizes="(max-width: 760px) 100vw, 50vw"
        />
      </div>
      <div className={styles.trustCopy}>
        <p className={styles.kicker}>{copyText('home.lookCloserMoveWithConfidence')}</p>
        <h2 id="trust-heading">
          {copyText('home.thereSMoreToAHome')}
          <br />
          {copyText('home.thanAGoodPhotograph')}
        </h2>
        <p>
          {copyText('home.trust')}
        </p>
        <div className={styles.trustPoints}>
          <div>
            <Check size={18} aria-hidden="true" />
            <div>
              <h3>{copyText('home.seeWhatSBeenChecked')}</h3>
              <p>
                {copyText('home.reviewEachListingSVerificationStatusAndAvailableDocu')}
              </p>
            </div>
          </div>
          <div>
            <Check size={18} aria-hidden="true" />
            <div>
              <h3>{copyText('home.askBeforeYouCommit')}</h3>
              <p>
                {copyText('home.contactTheOwnerOrAgentToDiscussThePropertyAndArrange')}
              </p>
            </div>
          </div>
          <div>
            <Check size={18} aria-hidden="true" />
            <div>
              <h3>{copyText('home.keepTheDetailsTogether')}</h3>
              <p>
                {copyText('home.followApplicationsAgreementsAndPaymentRecordsFromYou')}
              </p>
            </div>
          </div>
        </div>
        <Link href="/verification" className={styles.textLink}>
          {copyText('home.understandOurVerificationProcess')}{" "}
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function JourneySection() {
  const copyText = useTranslations();

  return (
    <section className={styles.section} aria-labelledby="journey-heading">
      <div className={styles.sectionHeading}>
        <h2 id="journey-heading">{copyText('home.aClearPathToYourNextPlace')}</h2>
        <p>{copyText('home.fromTheFirstLookToTheMomentYouReReadyToMove')}</p>
      </div>
      <ol className={styles.journey}>
        {[
          [
            copyText('home.findYourFit'),
            copyText('home.chooseANeighbourhoodSetYourBudgetAndExplorePropertie'),
          ],
          [
            copyText('home.takeACloserLook'),
            copyText('home.reviewTheDetailsAskYourQuestionsArrangeAnInspectionW'),
          ],
          [
            copyText('home.makeYourNextMove'),
            copyText('home.whenYouVeFoundTheRightPlaceFollowTheListingSApplicat'),
          ],
        ].map(([title, description], index) => (
          <li key={title}>
            <span className={styles.stepNumber}>0{index + 1}</span>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ol>
      <Link href="/how-it-works" className={styles.textLink}>
        {copyText('home.seeHowPropatiboxWorks')} <ArrowUpRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function OwnersSection() {
  const copyText = useTranslations();

  return (
    <section className={styles.ownersSection} aria-labelledby="owners-heading">
      <div className={styles.ownersIntro}>
        <p className={styles.kicker}>{copyText('home.forThePeopleBehindTheProperties')}</p>
        <h2 id="owners-heading">
          {copyText('home.makeMoreOf')}
          <br />
          {copyText('home.yourProperty')}
        </h2>
        <p>
          {copyText('home.fromTheFirstEnquiryToEverydayManagementGiveYourPrope')}
        </p>
        <Link href="/sign-up?role=landlord" className={styles.primaryButton}>
          {copyText('public.listYourProperty')} <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <div className={styles.ownerLinks}>
        <Link href="/sign-up?role=landlord">
          <span>
            <span className={styles.ownerLinkTitle}>
              {copyText('home.landlordsAndPropertyOwners')}
            </span>
            <span>{copyText('home.listingsTenantsPaymentsAndMaintenance')}</span>
          </span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
        <Link href="/sign-up?role=agent">
          <span>
            <span className={styles.ownerLinkTitle}>{copyText('home.agentsAndBrokers')}</span>
            <span>{copyText('home.yourPropertiesYourClientsYourNextOpportunity')}</span>
          </span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
        <Link href="/agreements">
          <span>
            <span className={styles.ownerLinkTitle}>
              {copyText('home.agreementsMadeClearer')}
            </span>
            <span>{copyText('home.keepTenancyDetailsAndDigitalSigningInOnePlace')}</span>
          </span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function FAQSection() {
  const copyText = useTranslations();
  const questions = [
    [
      copyText('home.whatDoesAVerifiedPropertyMean'),
      <>
        {copyText('home.verificationAnswer')} <Link href="/verification">{copyText('home.learnAboutVerification')}</Link>
      </>,
    ],
    [
      copyText('home.canIInspectAPropertyBeforeDeciding'),
      <>
        {copyText('home.inspectionAnswer')}
      </>,
    ],
    [
      copyText('home.areThereCostsBeyondTheAdvertisedPrice'),
      <>
        {copyText('home.feesAnswer')}
      </>,
    ],
    [
      copyText('home.howDoIListAProperty'),
      <>
        {copyText('home.listingAnswer')}
      </>,
    ],
  ];

  return (
    <section className={styles.faqSection} aria-labelledby="faq-heading">
      <div>
        <h2 id="faq-heading">{copyText('public.questionsAnswered')}</h2>
        <p>{copyText('public.stillNeedAHand')}</p>
        <Link href="/contact-us" className={styles.textLink}>
          {copyText('public.talkToOurTeam')} <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div className={styles.questions}>
        {questions.map(([question, answer]) => (
          <details key={String(question)}>
            <summary>
              {question}
              <Plus size={20} aria-hidden="true" />
            </summary>
            <div className={styles.answer}>{answer}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
