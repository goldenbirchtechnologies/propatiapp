import { cache } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Clock3,
  Flag,
  Globe2,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Star,
} from "lucide-react";

import {
  AgentAvatar,
  CredentialStatus,
  experienceLabel,
} from "../../find-agent/_components/agent-identity";
import e from "../../_components/editorial.module.css";
import s from "./profile.module.css";
import { Badge } from "@/components/ui/badge";
import { classificationLabel, credentialLabel } from "@/lib/agents/directory-options";
import { getPublicAgentProfile, type PublicAgentListing } from "@/lib/agents/public-directory";
import { AgentEnquiryPanel } from "../../find-agent/_components/agent-enquiry";

export const revalidate = 300;

// Share one profile read between the page and its metadata for this request.
const loadProfile = cache(getPublicAgentProfile);

type RouteParams = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: RouteParams }): Promise<Metadata> {
  const { id } = await params;
  const agent = await loadProfile(id).catch(() => null);
  if (!agent) {
    return { title: "Agent profile not found" };
  }
  return {
    title: `${agent.name} | Agent profile`,
    alternates: { canonical: `/agents/${agent.id}` },
    description:
      agent.bio?.slice(0, 155) ||
      `${agent.professionalTitle} in ${agent.locations[0] ?? "Nigeria"}. View verified credential status, services and active listings.`,
  };
}

function formatDate(value: string | null): string {
  if (!value) return "Not recorded";
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function formatPrice(value: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(value);
}

function humanize(value: string | null | undefined): string {
  if (!value) return "Not provided";
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function listingPricePeriod(listing: PublicAgentListing): string {
  if (!listing.pricePeriod) return "";
  return ` / ${listing.pricePeriod}`;
}

function ListingCard({ listing }: { listing: PublicAgentListing }) {
  return (
    <article className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-card">
      <div className="relative aspect-[16/9] bg-muted">
        {listing.coverImageUrl ? (
          <Image
            src={listing.coverImageUrl}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 420px"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-muted-foreground">
            <Building2 className="size-8" aria-hidden />
          </div>
        )}
      </div>
      <div className="p-4">
        <div className="flex flex-col gap-1">
          <h3 className="line-clamp-2 text-base font-semibold text-foreground">{listing.title}</h3>
          <span className="text-base font-semibold text-primary">
            {formatPrice(listing.price)}
            {listingPricePeriod(listing)}
          </span>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-1">
            {[listing.area, listing.city, listing.state].filter(Boolean).join(", ")}
          </span>
        </p>
        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">
            {humanize(listing.propertyType)} / {humanize(listing.listingType)}
          </p>
          <Link
            href={`/listings/${listing.id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            View listing
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default async function PublicAgentProfilePage({ params }: { params: RouteParams }) {
  const { id } = await params;
  const agent = await loadProfile(id);
  if (!agent) notFound();

  const years = experienceLabel(agent);
  const stats = [
    { label: "Experience", value: years ?? "Unlisted", icon: BriefcaseBusiness },
    { label: "Active listings", value: agent.listingCount, icon: Building2 },
    { label: "Completed mandates", value: agent.completedMandates, icon: CheckCircle2 },
    {
      label: `${agent.reviewCount} verified ${agent.reviewCount === 1 ? "review" : "reviews"}`,
      value: agent.rating !== null ? `${agent.rating.toFixed(1)} / 5` : "No rating",
      icon: Star,
    },
  ];
  return (
    <div className={e.page}>
      <section className={e.hero}>
        <div className={e.wrap}>
          <Link className={s.back} href="/find-agent">
            <ArrowLeft size={16} /> Agent directory
          </Link>
          <div className={s.identity}>
            <AgentAvatar agent={agent} large />
            <div className={s.name}>
              <div className={s.status}>
                <a href="#professional-credentials">
                  <CredentialStatus status={agent.credentialStatus} />
                </a>
                <span>{classificationLabel(agent.classification)}</span>
              </div>
              <h1>{agent.name}</h1>
              <p>
                {agent.professionalTitle}
                {agent.agencyName && ` · ${agent.agencyName}`}
              </p>
              {agent.locations.length > 0 && (
                <p className={s.location}>
                  <MapPin size={16} />
                  {agent.locations.slice(0, 3).join(", ")}
                  {agent.locations.length > 3 && (
                    <a href="#areas">+{agent.locations.length - 3} more</a>
                  )}
                </p>
              )}
            </div>
            <div className={s.actions}>
              <a className={e.button} href="#enquire">
                <MessageSquare size={16} /> Send an enquiry
              </a>
              {agent.listings.length > 0 && (
                <a className={e.link} href="#active-listings">
                  View listings <ArrowRight size={16} />
                </a>
              )}
            </div>
          </div>
        </div>
        <div aria-hidden className={`${e.scene} ${s.home}`} />
      </section>
      <div className={`${e.wrap} ${s.layout}`}>
        <div className={s.content}>
          <dl className={s.stats}>
            {stats.map(({ label, value, icon: Icon }) => (
              <div key={label}>
                <dt>
                  <Icon size={17} />
                  {label}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <nav aria-label="Profile sections" className={s.nav}>
            <a href="#profile-overview">Overview</a>
            <a href="#professional-credentials">Credentials</a>
            <a href="#services-expertise">Services</a>
            <a href="#active-listings">Listings</a>
            <a href="#verified-reviews">Reviews</a>
          </nav>
          <section id="profile-overview">
            <h2>About {agent.name.split(" ")[0]}</h2>
            <p className="mt-4 leading-7 text-muted-foreground">
              {agent.bio || "This agent hasn’t added a professional summary yet."}
            </p>
          </section>
          <section id="professional-credentials">
            <div className={s.heading}>
              <h2>Professional credentials</h2>
              <Link href="/contact-us">
                <Flag size={14} />
                Report information
              </Link>
            </div>
            {agent.credentials.length > 0 ? (
              <div className="mt-4 space-y-3">
                {agent.credentials.map((credential) => (
                  <article
                    key={`${credential.board}-${credential.registrationReference ?? credential.licenseType}`}
                    className="rounded-[var(--radius-card)] border border-border bg-card p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className="rounded-full bg-primary/10 text-primary">
                            <BadgeCheck className="size-3.5" aria-hidden />
                            Approved
                          </Badge>
                          <p className="font-semibold text-foreground">
                            {credentialLabel(credential.board)}
                          </p>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">
                          {credential.licenseType}
                          {credential.issuingBody ? ` issued by ${credential.issuingBody}` : ""}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Last reviewed: {formatDate(credential.lastVerifiedAt)}
                      </p>
                    </div>
                    <dl className="mt-4 grid gap-4 border-t border-border pt-4 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-xs text-muted-foreground">Registration reference</dt>
                        <dd className="mt-1 font-medium text-foreground">
                          {credential.registrationReference || "Not published"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Recorded validity</dt>
                        <dd className="mt-1 font-medium text-foreground">
                          {credential.validUntil
                            ? `Valid until ${formatDate(credential.validUntil)}`
                            : "No expiry date recorded"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">What was checked</dt>
                        <dd className="mt-1 font-medium text-foreground">
                          Credential status and expiry
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            ) : (
              <div className={s.notice}>
                <div className="flex items-start gap-3">
                  <Clock3 className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                  <div>
                    <h3 className="font-semibold text-foreground">
                      {agent.credentialStatus === "pending"
                        ? "Professional credential in review"
                        : "No approved professional credential recorded"}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Check the agent’s registration directly with the issuing body before you
                      proceed.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <p className={s.scope}>
              <ShieldCheck size={17} />
              Account approval, identity and agency checks are separate from professional credential
              verification.
            </p>
            <Link href="/verification" className={e.link}>
              How verification works <ArrowRight size={15} />
            </Link>
          </section>
          <section id="services-expertise">
            <h2>Services and expertise</h2>
            <div className={s.expertise}>
              <div>
                <h3>Services offered</h3>
                {agent.services.length > 0 ? (
                  <ul className="mt-3 space-y-2.5">
                    {agent.services.map((service) => (
                      <li
                        key={service}
                        className="flex items-start gap-2 text-sm text-muted-foreground"
                      >
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        {service}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">No services provided.</p>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-foreground">Property focus</h3>
                {agent.specializations.length > 0 || agent.focusAreas.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[...new Set([...agent.specializations, ...agent.focusAreas])].map((item) => (
                      <span key={item} className={s.tag}>
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">No property focus provided.</p>
                )}
                {agent.primaryExpertise ? (
                  <p className="mt-4 border-t border-border pt-4 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">Primary expertise:</span>{" "}
                    {agent.primaryExpertise}
                  </p>
                ) : null}
                {agent.languages.length > 0 ? (
                  <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
                    <Globe2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {agent.languages.join(", ")}
                  </p>
                ) : null}
              </div>
            </div>

            <div id="areas" className={s.areas}>
              <h3 className="text-sm font-semibold text-foreground">Areas served</h3>
              {agent.locations.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {agent.locations.map((location) => (
                    <Link
                      key={location}
                      href={`/find-agent?territory=${encodeURIComponent(location)}#directory`}
                      className={s.tag}
                    >
                      <MapPin className="size-3.5" aria-hidden />
                      {location}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">No service areas provided.</p>
              )}
            </div>
          </section>

          <section id="active-listings">
            <div className={s.heading}>
              <h2>Active listings</h2>
              <span>{agent.listingCount} active</span>
            </div>
            {agent.listings.length > 0 ? (
              <div className={s.listings}>
                {agent.listings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
            ) : (
              <div className={s.empty}>
                <Building2 size={23} />
                <p>This agent has no active listings.</p>
                <Link href="/listings">
                  Browse properties <ArrowRight size={15} />
                </Link>
              </div>
            )}
          </section>
          <section id="verified-reviews">
            <div className={s.heading}>
              <h2>Verified reviews</h2>
              {agent.rating !== null && (
                <span>
                  <Star size={15} />
                  {agent.rating.toFixed(1)} from {agent.reviewCount}
                </span>
              )}
            </div>
            {agent.reviews.length > 0 ? (
              <div className="mt-5 divide-y divide-border border-y border-border">
                {agent.reviews.map((review) => (
                  <article key={review.id} className="py-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className="flex items-center gap-1"
                        aria-label={`${review.rating} out of 5 stars`}
                      >
                        {Array.from({ length: 5 }).map((_, index) => (
                          <Star
                            key={index}
                            className={`size-4 ${
                              index < review.rating ? "fill-primary text-primary" : "text-border"
                            }`}
                            aria-hidden
                          />
                        ))}
                        <span className="ml-1.5 text-sm font-medium text-foreground">
                          Verified client
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(review.verifiedAt ?? review.createdAt)}
                      </p>
                    </div>
                    {review.comment ? (
                      <p className="mt-3 max-w-[72ch] text-sm leading-7 text-muted-foreground">
                        {review.comment}
                      </p>
                    ) : (
                      <p className="mt-3 text-sm text-muted-foreground">
                        This client left a rating without a written comment.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className={s.empty}>
                <Star size={22} />
                No verified reviews yet.
              </div>
            )}
          </section>
        </div>
        <aside className={s.aside}>
          <AgentEnquiryPanel
            agent={{
              id: agent.id,
              name: agent.name,
              professionalTitle: agent.professionalTitle,
              services: agent.services,
            }}
          />
        </aside>
      </div>
    </div>
  );
}
