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
  UserRoundCheck,
} from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  classificationLabel,
  credentialLabel,
} from "@/lib/agents/directory-options";
import {
  getPublicAgentProfile,
  type PublicAgentListing,
} from "@/lib/agents/public-directory";
import { AgentEnquiryPanel } from "../../find-agent/_components/agent-enquiry";

export const revalidate = 300;

type RouteParams = Promise<{ id: string }>;

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const { id } = await params;
  const agent = await getPublicAgentProfile(id).catch(() => null);
  if (!agent) {
    return { title: "Agent profile not found | PropatiBox" };
  }
  return {
    title: `${agent.name} | Agent profile | PropatiBox`,
    description:
      agent.bio?.slice(0, 155) ||
      `${agent.professionalTitle} in ${agent.locations[0] ?? "Nigeria"}. View verified credential status, services and active listings.`,
  };
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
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
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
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
          <div className="grid h-full place-items-center text-muted-foreground">
            <Building2 className="size-8" aria-hidden />
          </div>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 text-base font-semibold text-foreground">
            {listing.title}
          </h3>
          <span className="shrink-0 text-sm font-semibold text-foreground">
            {formatPrice(listing.price)}
            {listingPricePeriod(listing)}
          </span>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-1">
            {[listing.area, listing.city, listing.state]
              .filter(Boolean)
              .join(", ")}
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

function ProfileStat({
  value,
  label,
  icon: Icon,
}: {
  value: string | number;
  label: string;
  icon: typeof Star;
}) {
  return (
    <div className="border-border px-4 py-4 text-center first:pl-0 last:pr-0 sm:border-l sm:first:border-l-0">
      <Icon className="mx-auto size-4 text-muted-foreground" aria-hidden />
      <p className="mt-2 text-lg font-semibold text-foreground">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export default async function PublicAgentProfilePage({
  params,
}: {
  params: RouteParams;
}) {
  const { id } = await params;
  const agent = await getPublicAgentProfile(id);

  if (!agent) notFound();

  const years =
    agent.yearsExperience !== null
      ? `${agent.yearsExperience} ${agent.yearsExperience === 1 ? "year" : "years"}`
      : agent.experienceRange
        ? `${agent.experienceRange} years`
        : null;

  return (
    <div className="bg-background">
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href="/find-agent"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to verified agents
        </Link>
      </div>

      <section className="border-y border-border bg-muted/20">
        <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 md:py-10 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-start">
            <Avatar className="size-24 shrink-0 border-2 border-card bg-muted shadow-sm md:size-28">
              {agent.avatarUrl ? (
                <AvatarImage
                  src={agent.avatarUrl}
                  alt={`${agent.name} professional photo`}
                />
              ) : null}
              <AvatarFallback className="text-2xl font-semibold">
                {initials(agent.name)}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {agent.credentialStatus === "verified" ? (
                  <Badge variant="success" className="rounded-full px-2.5">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    Professional credential verified
                  </Badge>
                ) : (
                  <Badge variant="outline" className="rounded-full px-2.5">
                    <Clock3 className="size-3.5" aria-hidden />
                    {agent.credentialStatus === "pending"
                      ? "Credential in review"
                      : "Professional credential not verified"}
                  </Badge>
                )}
                <Badge variant="outline" className="rounded-full">
                  {classificationLabel(agent.classification)}
                </Badge>
              </div>
              <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-foreground sm:text-5xl">
                {agent.name}
              </h1>
              <p className="mt-2 text-lg text-muted-foreground">
                {agent.professionalTitle}
              </p>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-foreground">
                {agent.agencyName ? (
                  <span className="flex items-center gap-2">
                    <Building2
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                    {agent.agencyName}
                  </span>
                ) : null}
                {agent.locations[0] ? (
                  <span className="flex items-center gap-2">
                    <MapPin
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                    {agent.locations[0]}
                  </span>
                ) : null}
                {years ? (
                  <span className="flex items-center gap-2">
                    <BriefcaseBusiness
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                    {years} experience
                  </span>
                ) : null}
              </div>

              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button asChild className="h-11 px-5">
                  <Link href="#enquire">
                    <MessageSquare className="size-4" aria-hidden />
                    Send an enquiry
                  </Link>
                </Button>
                {agent.listings.length > 0 ? (
                  <Button asChild variant="outline" className="h-11 px-5">
                    <Link href="#active-listings">
                      View active listings
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1360px] gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:px-8 lg:py-14">
        <main className="min-w-0 space-y-10">
          <section aria-labelledby="profile-overview">
            <div className="flex items-center gap-2">
              <UserRoundCheck className="size-5 text-primary" aria-hidden />
              <h2
                id="profile-overview"
                className="text-2xl font-semibold tracking-[-0.025em] text-foreground"
              >
                Professional overview
              </h2>
            </div>
            <p className="mt-4 max-w-[72ch] text-base leading-8 text-muted-foreground">
              {agent.bio ||
                "This agent has not added a professional summary yet."}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-0 rounded-[var(--radius-card)] border border-border bg-card sm:grid-cols-4">
              <ProfileStat
                value={
                  agent.rating !== null ? agent.rating.toFixed(1) : "No reviews"
                }
                label="Verified rating"
                icon={Star}
              />
              <ProfileStat
                value={agent.reviewCount}
                label="Verified reviews"
                icon={MessageSquare}
              />
              <ProfileStat
                value={agent.listingCount}
                label="Active listings"
                icon={Building2}
              />
              <ProfileStat
                value={agent.completedMandates}
                label="Completed mandates"
                icon={CheckCircle2}
              />
            </div>
          </section>

          <section aria-labelledby="professional-credentials">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" aria-hidden />
                <h2
                  id="professional-credentials"
                  className="text-2xl font-semibold tracking-[-0.025em] text-foreground"
                >
                  Professional credentials
                </h2>
              </div>
              <Link
                href="/contact-us"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <Flag className="size-3.5" aria-hidden />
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
                        {credential.issuingBody
                          ? ` issued by ${credential.issuingBody}`
                          : ""}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Last reviewed: {formatDate(credential.lastVerifiedAt)}
                    </p>
                  </div>
                  <dl className="mt-4 grid gap-4 border-t border-border pt-4 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Registration reference
                      </dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {credential.registrationReference || "Not published"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Recorded validity
                      </dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {credential.validUntil
                          ? `Valid until ${formatDate(credential.validUntil)}`
                          : "No expiry date recorded"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        What was checked
                      </dt>
                      <dd className="mt-1 font-medium text-foreground">
                        Credential status and expiry
                      </dd>
                    </div>
                  </dl>
                </article>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-[var(--radius-card)] border border-dashed border-border bg-card p-5">
                <div className="flex items-start gap-3">
                  <Clock3
                    className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <div>
                    <h3 className="font-semibold text-foreground">
                      {agent.credentialStatus === "pending"
                        ? "Professional credential in review"
                        : "No approved professional credential recorded"}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      This profile does not currently carry the verified badge.
                      Its account is listed, but professional credential
                      verification has not been approved.
                    </p>
                  </div>
                </div>
              </div>
            )}
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              A credential badge is not a guarantee of identity verification,
              agency verification or every statement in this profile.
            </p>
          </section>

          <section aria-labelledby="services-expertise">
            <div className="flex items-center gap-2">
              <Building2 className="size-5 text-primary" aria-hidden />
              <h2
                id="services-expertise"
                className="text-2xl font-semibold tracking-[-0.025em] text-foreground"
              >
                Services and expertise
              </h2>
            </div>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div className="rounded-[var(--radius-card)] border border-border bg-card p-5">
                <h3 className="text-sm font-semibold text-foreground">
                  Services offered
                </h3>
                {agent.services.length > 0 ? (
                  <ul className="mt-3 space-y-2.5">
                    {agent.services.map((service) => (
                      <li
                        key={service}
                        className="flex items-start gap-2 text-sm text-muted-foreground"
                      >
                        <CheckCircle2
                          className="mt-0.5 size-4 shrink-0 text-primary"
                          aria-hidden
                        />
                        {service}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No services provided.
                  </p>
                )}
              </div>

              <div className="rounded-[var(--radius-card)] border border-border bg-card p-5">
                <h3 className="text-sm font-semibold text-foreground">
                  Property focus
                </h3>
                {agent.specializations.length > 0 ||
                agent.focusAreas.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[...agent.specializations, ...agent.focusAreas].map(
                      (item) => (
                        <span
                          key={item}
                          className="rounded-full border border-border bg-muted/45 px-3 py-1.5 text-xs text-foreground"
                        >
                          {item}
                        </span>
                      ),
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No property focus provided.
                  </p>
                )}
                {agent.primaryExpertise ? (
                  <p className="mt-4 border-t border-border pt-4 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">
                      Primary expertise:
                    </span>{" "}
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

            <div className="mt-5 rounded-[var(--radius-card)] border border-border bg-card p-5">
              <h3 className="text-sm font-semibold text-foreground">
                Areas served
              </h3>
              {agent.locations.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {agent.locations.map((location) => (
                    <Link
                      key={location}
                      href={`/find-agent?territory=${encodeURIComponent(location)}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground hover:border-primary/35 hover:text-primary"
                    >
                      <MapPin className="size-3.5" aria-hidden />
                      {location}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  No service areas provided.
                </p>
              )}
            </div>
          </section>

          <section
            id="active-listings"
            aria-labelledby="active-listings-heading"
          >
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2
                  id="active-listings-heading"
                  className="text-2xl font-semibold tracking-[-0.025em] text-foreground"
                >
                  Active listings
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Current properties managed by this professional.
                </p>
              </div>
              <span className="text-sm font-medium text-muted-foreground">
                {agent.listingCount} active
              </span>
            </div>
            {agent.listings.length > 0 ? (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {agent.listings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
            ) : (
              <div className="mt-5 rounded-[var(--radius-card)] border border-dashed border-border bg-card px-5 py-10 text-center">
                <Building2
                  className="mx-auto size-7 text-muted-foreground"
                  aria-hidden
                />
                <p className="mt-3 font-medium text-foreground">
                  No active listings
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  This agent has no active public listings right now.
                </p>
              </div>
            )}
          </section>

          <section aria-labelledby="verified-reviews">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2
                  id="verified-reviews"
                  className="text-2xl font-semibold tracking-[-0.025em] text-foreground"
                >
                  Verified reviews
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Reviews shown here have a verified review status.
                </p>
              </div>
              {agent.rating !== null ? (
                <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Star
                    className="size-4 fill-current text-primary"
                    aria-hidden
                  />
                  {agent.rating.toFixed(1)} from {agent.reviewCount}
                </span>
              ) : null}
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
                              index < review.rating
                                ? "fill-primary text-primary"
                                : "text-border"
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
              <div className="mt-5 rounded-[var(--radius-card)] border border-dashed border-border bg-card px-5 py-10 text-center">
                <Star
                  className="mx-auto size-7 text-muted-foreground"
                  aria-hidden
                />
                <p className="mt-3 font-medium text-foreground">
                  No reviews yet
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  No verified client review has been published for this agent.
                </p>
              </div>
            )}
          </section>
        </main>

        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <AgentEnquiryPanel
            agent={{
              id: agent.id,
              name: agent.name,
              professionalTitle: agent.professionalTitle,
              services: agent.services,
            }}
          />

          <div className="mt-4 rounded-[var(--radius-card)] border border-border bg-muted/25 p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              Verification scope
            </p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {agent.credentialStatus === "verified"
                ? "PropatiBox has recorded an approved, unexpired professional credential for this agent. Identity and agency verification are separate checks and are not implied by this badge."
                : "This profile does not currently carry a verified professional credential badge. Account approval, identity checks and agency checks are separate processes."}
            </p>
            <Link
              href="/verification"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              How verification works
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
