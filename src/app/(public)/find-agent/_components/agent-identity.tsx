import { useTranslations } from 'next-intl';
import { BadgeCheck, Clock3, CircleDashed } from "lucide-react";
import type { PublicAgent } from "@/lib/agents/public-directory";
import { Portrait } from "./portrait";
import s from "./agent.module.css";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function AgentAvatar({ agent, large = false }: { agent: PublicAgent; large?: boolean }) {
  return (
    <span className={s.avatar} data-large={large} aria-hidden>
      {initials(agent.name)}
      {agent.avatarUrl && <Portrait url={agent.avatarUrl} />}
    </span>
  );
}

export function CredentialStatus({ status }: { status: PublicAgent["credentialStatus"] }) {
  const copyText = useTranslations();

  const verified = status === "verified";
  const pending = status === "pending";
  const Icon = verified ? BadgeCheck : pending ? Clock3 : CircleDashed;
  return (
    <span className={s.status} data-status={status}>
      <Icon size={15} aria-hidden />
      {verified ? copyText('discovery.verifiedCredential') : pending ? copyText('discovery.credentialInReview') : copyText('common.notVerified')}
    </span>
  );
}

export function experienceLabel(agent: PublicAgent) {
  if (agent.yearsExperience !== null)
    return `${agent.yearsExperience} ${agent.yearsExperience === 1 ? "year" : "years"}`;
  return agent.experienceRange ? `${agent.experienceRange} years` : null;
}
