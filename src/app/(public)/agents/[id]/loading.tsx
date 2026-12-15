import { useTranslations } from 'next-intl';
import e from "../../_components/editorial.module.css";
import s from "./profile.module.css";

export default function AgentProfileLoading() {
  const copyText = useTranslations();

  return (
    <div className={e.page} role="status">
      <span className="sr-only">{copyText('discovery.loadingAgentProfile')}</span>
      <section className={e.hero} aria-hidden>
        <div className={e.wrap}>
          <div className="flex gap-6 items-center py-24 animate-pulse">
            <div className="size-20 shrink-0 rounded-full bg-muted md:size-32" />
            <div className="w-full max-w-xs space-y-4">
              <div className="h-5 w-2/3 rounded bg-muted" />
              <div className="h-12 rounded bg-muted" />
              <div className="h-5 w-4/5 rounded bg-muted" />
            </div>
          </div>
        </div>
        <div className={`${e.scene} ${s.home}`} />
      </section>
      <div className={`${e.wrap} ${s.layout} animate-pulse`} aria-hidden>
        <div className="space-y-6">
          <div className="h-32 rounded-xl bg-muted" />
          <div className="h-56 rounded-xl bg-muted" />
        </div>
        <div className="h-96 rounded-xl bg-muted" />
      </div>
    </div>
  );
}
