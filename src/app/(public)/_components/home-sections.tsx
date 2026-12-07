import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Plus } from "lucide-react";
import styles from "./home.module.css";

export function TrustSection() {
  return (
    <section className={styles.trustSection} aria-labelledby="trust-heading">
      <div className={styles.trustImage}>
        <Image
          src="/images/home/interior.webp"
          alt="Sunlit living room with large windows, indoor plants and natural wood furniture"
          fill
          sizes="(max-width: 760px) 100vw, 50vw"
        />
      </div>
      <div className={styles.trustCopy}>
        <p className={styles.kicker}>Look closer. Move with confidence.</p>
        <h2 id="trust-heading">
          There’s more to a home
          <br />
          than a good photograph.
        </h2>
        <p>
          A clear picture of the property. A person you can reach. The
          information to take your next step.
        </p>
        <div className={styles.trustPoints}>
          <div>
            <Check size={18} aria-hidden="true" />
            <div>
              <h3>See what’s been checked</h3>
              <p>
                Review each listing’s verification status and available
                documents.
              </p>
            </div>
          </div>
          <div>
            <Check size={18} aria-hidden="true" />
            <div>
              <h3>Ask before you commit</h3>
              <p>
                Contact the owner or agent to discuss the property and arrange
                an inspection.
              </p>
            </div>
          </div>
          <div>
            <Check size={18} aria-hidden="true" />
            <div>
              <h3>Keep the details together</h3>
              <p>
                Follow applications, agreements and payment records from your
                account.
              </p>
            </div>
          </div>
        </div>
        <Link href="/verification" className={styles.textLink}>
          Understand our verification process{" "}
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function JourneySection() {
  return (
    <section className={styles.section} aria-labelledby="journey-heading">
      <div className={styles.sectionHeading}>
        <h2 id="journey-heading">A clear path to your next place.</h2>
        <p>From the first look to the moment you’re ready to move.</p>
      </div>
      <ol className={styles.journey}>
        {[
          [
            "Find your fit",
            "Choose a neighbourhood, set your budget, and explore properties that work for you.",
          ],
          [
            "Take a closer look",
            "Review the details. Ask your questions. Arrange an inspection with the owner or agent.",
          ],
          [
            "Make your next move",
            "When you’ve found the right place, follow the listing’s application or booking steps.",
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
        See how PropatiBox works <ArrowUpRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function OwnersSection() {
  return (
    <section className={styles.ownersSection} aria-labelledby="owners-heading">
      <div className={styles.ownersIntro}>
        <p className={styles.kicker}>For the people behind the properties</p>
        <h2 id="owners-heading">
          Make more of
          <br />
          your property.
        </h2>
        <p>
          From the first enquiry to everyday management, give your property the
          attention it deserves.
        </p>
        <Link href="/sign-up?role=landlord" className={styles.primaryButton}>
          List your property <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <div className={styles.ownerLinks}>
        <Link href="/sign-up?role=landlord">
          <span>
            <span className={styles.ownerLinkTitle}>
              Landlords & property owners
            </span>
            <span>Listings, tenants, payments and maintenance.</span>
          </span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
        <Link href="/sign-up?role=agent">
          <span>
            <span className={styles.ownerLinkTitle}>Agents & brokers</span>
            <span>Your properties, your clients, your next opportunity.</span>
          </span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
        <Link href="/agreements">
          <span>
            <span className={styles.ownerLinkTitle}>
              Agreements, made clearer
            </span>
            <span>Keep tenancy details and digital signing in one place.</span>
          </span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

const questions = [
  [
    "What does a verified property mean?",
    <>
      Verification statuses reflect the checks recorded for a listing. Open the
      property to review its current status and available documents. The scope
      of checks can differ, so review the details and ask questions before
      committing. <Link href="/verification">Learn about verification.</Link>
    </>,
  ],
  [
    "Can I inspect a property before deciding?",
    <>
      Open the listing and use its inspection or contact option to arrange a
      visit with the responsible owner or agent. Confirm the date, access
      arrangements and any requirements with them.
    </>,
  ],
  [
    "Are there costs beyond the advertised price?",
    <>
      There may be service charges, deposits or other fees. Check the price
      period and cost breakdown on the listing, then confirm the full amount
      with the owner or agent before proceeding.
    </>,
  ],
  [
    "How do I list a property?",
    <>
      Create a landlord or agent account, complete your profile, and follow the
      property listing steps in your dashboard. Add accurate details, clear
      photographs and the requested documents.
    </>,
  ],
];

export function FAQSection() {
  return (
    <section className={styles.faqSection} aria-labelledby="faq-heading">
      <div>
        <h2 id="faq-heading">Questions, answered.</h2>
        <p>Still need a hand?</p>
        <Link href="/contact-us" className={styles.textLink}>
          Talk to our team <ArrowRight size={17} aria-hidden="true" />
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
