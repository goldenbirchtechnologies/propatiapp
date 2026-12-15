import { useTranslations } from 'next-intl';
import e from "../_components/editorial.module.css";
import s from "./directory.module.css";

export default function FindAgentLoading() {
  const copyText = useTranslations();

  return (
    <div className={e.page} role="status">
      <span className="sr-only">{copyText('discovery.loadingAgentDirectory')}</span>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className={s.copy}>
            <p className={e.kicker}>{copyText('workspace.agentDirectory')}</p>
            <h1>
              {copyText('discovery.findA')} <em>{copyText('discovery.localAgent')}</em>
            </h1>
            <div className="h-32" />
          </div>
        </div>
        <div className={`${e.scene} ${s.scene}`} aria-hidden />
      </section>
      <div className={e.wrap} aria-hidden>
        <div className={`${s.search} h-48 md:h-24`} />
        <div className={s.results}>
          <div className="h-10 w-40 animate-pulse rounded-lg bg-muted" />
          <div className={s.cards}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
