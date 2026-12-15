import { useTranslations } from 'next-intl';
import Link from "next/link";
import { ArrowUpRight, BriefcaseBusiness, Building2, MapPin, Star } from "lucide-react";
import { classificationLabel, credentialLabel } from "@/lib/agents/directory-options";
import type { PublicAgent } from "@/lib/agents/public-directory";
import { AgentAvatar, CredentialStatus, experienceLabel } from "./agent-identity";
import { AgentEnquiryDialog } from "./agent-enquiry";
import e from "../../_components/editorial.module.css";
import s from "./agent.module.css";

function formatVerifiedDate(value: string | null): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function AgentDirectoryCard({ agent }: { agent: PublicAgent }) {
  const copyText = useTranslations();

  const primaryCredential = agent.credentials[0];
  const verifiedDate = formatVerifiedDate(agent.lastVerifiedAt);

  const experience = experienceLabel(agent);
  const specialties = [...new Set([...agent.specializations, ...agent.services])];
  const path = `/agents/${agent.id}`;

  return (
    <article className={s.card}>
      <div className={s.identity}>
        <Link href={path} aria-label={`View ${agent.name}’s profile`}>
          <AgentAvatar agent={agent} />
        </Link>
        <div>
          <CredentialStatus status={agent.credentialStatus} />
          <h3>
            <Link href={path}>{agent.name}</Link>
          </h3>
          <p>{agent.professionalTitle}</p>
        </div>
      </div>
      {primaryCredential && (
        <p className={s.credential}>
          {credentialLabel(primaryCredential.board)}
          {primaryCredential.issuingBody && ` · ${primaryCredential.issuingBody}`}
          {verifiedDate && ` · Checked ${verifiedDate}`}
        </p>
      )}
      <div className={s.details}>
        <p>
          <Building2 />
          {classificationLabel(agent.classification)}
          {agent.agencyName && ` · ${agent.agencyName}`}
        </p>
        <p>
          <MapPin />
          {agent.locations.slice(0, 3).join(", ") || copyText('discovery.serviceAreaNotProvided')}
        </p>
        <p>
          <BriefcaseBusiness />
          {experience ? `${experience} experience` : copyText('discovery.experienceNotProvided')}
          {agent.primaryExpertise && ` · ${agent.primaryExpertise}`}
        </p>
      </div>
      {agent.bio && <p className="line-clamp-2">{agent.bio}</p>}
      {specialties.length > 0 && (
        <div className={s.tags}>
          {specialties.slice(0, 2).map((item) => (
            <span key={item}>{item}</span>
          ))}
          {specialties.length > 2 && (
            <Link href={path + "#services-expertise"}>+{specialties.length - 2} more</Link>
          )}
        </div>
      )}
      <dl className={s.numbers}>
        <div>
          <dt>{agent.reviewCount ? `${agent.reviewCount} verified` : copyText('discovery.reviews')}</dt>
          <dd>
            {agent.rating !== null ? (
              <>
                <Star size={15} />
                {agent.rating.toFixed(1)}
              </>
            ) : (
              copyText('discovery.noneYet')
            )}
          </dd>
        </div>
        <div>
          <dt>{copyText('common.activeListings')}</dt>
          <dd>{agent.listingCount}</dd>
        </div>
        <div>
          <dt>{copyText('discovery.completedMandates')}</dt>
          <dd>{agent.completedMandates}</dd>
        </div>
      </dl>
      <div className={s.actions}>
        <Link className={e.button} href={path}>
          {copyText('navigation.viewProfile')} <ArrowUpRight size={16} />
        </Link>
        <AgentEnquiryDialog
          agent={{
            id: agent.id,
            name: agent.name,
            professionalTitle: agent.professionalTitle,
            services: agent.services,
          }}
          className={e.outline}
        />
      </div>
    </article>
  );
}
