import Link from "next/link";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CalendarCheck2,
  Clock3,
  MapPin,
  ShieldCheck,
  Star,
} from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  classificationLabel,
  credentialLabel,
} from "@/lib/agents/directory-options";
import type { PublicAgent } from "@/lib/agents/public-directory";
import { AgentEnquiryDialog } from "./agent-enquiry";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatVerifiedDate(value: string | null): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function AgentDirectoryCard({ agent }: { agent: PublicAgent }) {
  const primaryCredential = agent.credentials[0];
  const verifiedDate = formatVerifiedDate(agent.lastVerifiedAt);
  const experience =
    agent.yearsExperience !== null
      ? `${agent.yearsExperience} ${agent.yearsExperience === 1 ? "year" : "years"}`
      : agent.experienceRange
        ? `${agent.experienceRange} years`
        : null;
  const enquireAgent = {
    id: agent.id,
    name: agent.name,
    professionalTitle: agent.professionalTitle,
    services: agent.services,
  };

  return (
    <article className="flex h-full min-w-0 flex-col rounded-[var(--radius-card)] border border-border bg-card shadow-sm">
      <div className="flex min-w-0 items-start gap-3.5 p-5 pb-4">
        <Avatar className="size-14 shrink-0 border border-border bg-muted">
          {agent.avatarUrl ? (
            <AvatarImage src={agent.avatarUrl} alt="" />
          ) : null}
          <AvatarFallback className="text-sm font-semibold text-foreground">
            {initials(agent.name)}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 max-w-full truncate text-lg font-semibold tracking-[-0.015em] text-foreground">
              <Link href={`/agents/${agent.id}`} className="hover:underline">
                {agent.name}
              </Link>
            </h3>
            {primaryCredential ? (
              <Badge
                variant="success"
                className="h-5 rounded-full border-primary/20 bg-primary/10 px-2 text-[11px] text-primary"
              >
                <ShieldCheck className="size-3" aria-hidden />
                Verified
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="h-5 rounded-full px-2 text-[11px] text-muted-foreground"
              >
                <Clock3 className="size-3" aria-hidden />
                {agent.credentialStatus === "pending"
                  ? "Credential in review"
                  : "Not verified"}
              </Badge>
            )}
          </div>
          <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
            {agent.professionalTitle}
          </p>
          <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {agent.isAgency ? (
              <Building2 className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <BriefcaseBusiness className="size-3.5 shrink-0" aria-hidden />
            )}
            <span className="truncate">
              {classificationLabel(agent.classification)}
              {agent.agencyName ? ` at ${agent.agencyName}` : ""}
            </span>
          </p>
        </div>
      </div>

      {primaryCredential ? (
        <div className="mx-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[var(--radius-btn)] border border-primary/15 bg-primary/[0.045] px-3 py-2 text-xs text-foreground">
          <ShieldCheck className="size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="font-medium">
            {credentialLabel(primaryCredential.board)}
          </span>
          {primaryCredential.issuingBody ? (
            <>
              <span className="text-border" aria-hidden>
                /
              </span>
              <span className="line-clamp-1 text-muted-foreground">
                {primaryCredential.issuingBody}
              </span>
            </>
          ) : null}
          {verifiedDate ? (
            <>
              <span className="text-border" aria-hidden>
                /
              </span>
              <span className="text-muted-foreground">
                Checked {verifiedDate}
              </span>
            </>
          ) : null}
        </div>
      ) : (
        <div className="mx-5 flex items-center gap-2 rounded-[var(--radius-btn)] border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <Clock3 className="size-3.5 shrink-0" aria-hidden />
          {agent.credentialStatus === "pending"
            ? "Professional credential is in review"
            : "No approved professional credential recorded"}
        </div>
      )}

      <div className="flex flex-1 flex-col p-5 pt-4">
        <p className="line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-muted-foreground">
          {agent.bio || "This agent has not added a professional summary yet."}
        </p>

        <div className="mt-4 space-y-2 text-sm">
          <p className="flex items-start gap-2 text-foreground">
            <MapPin
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span className="line-clamp-2">
              {agent.locations.length > 0
                ? agent.locations.slice(0, 3).join(", ")
                : "Service area not provided"}
            </span>
          </p>
          <p className="flex items-start gap-2 text-foreground">
            <CalendarCheck2
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span>
              {experience ? `${experience} experience` : "Experience not provided"}
              {agent.primaryExpertise ? ` in ${agent.primaryExpertise}` : ""}
            </span>
          </p>
        </div>

        {agent.services.length > 0 || agent.specializations.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {agent.specializations.slice(0, 2).map((specialization) => (
              <span
                key={specialization}
                className="inline-flex rounded-full border border-border bg-muted/45 px-2.5 py-1 text-xs text-foreground"
              >
                {specialization}
              </span>
            ))}
            {agent.services.slice(0, 2).map((service) => (
              <span
                key={service}
                className="inline-flex rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground"
              >
                {service}
              </span>
            ))}
            {agent.specializations.length + agent.services.length > 4 ? (
              <span className="inline-flex px-1 py-1 text-xs text-muted-foreground">
                +{agent.specializations.length + agent.services.length - 4} more
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto grid grid-cols-3 gap-3 border-t border-border pt-4 text-center">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {agent.rating !== null ? agent.rating.toFixed(1) : "No reviews yet"}
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
              {agent.rating !== null ? (
                <Star className="size-3 fill-current" aria-hidden />
              ) : null}
              {agent.reviewCount > 0
                ? `${agent.reviewCount} verified`
                : "Client reviews"}
            </p>
          </div>
          <div className="border-x border-border">
            <p className="text-sm font-semibold text-foreground">
              {agent.listingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Active listings
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {agent.completedMandates}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Completed mandates
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-border p-5 pt-4">
        <Button asChild className="h-10">
          <Link href={`/agents/${agent.id}`}>
            View profile
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </Button>
        <AgentEnquiryDialog agent={enquireAgent} className="w-full" />
      </div>
    </article>
  );
}
