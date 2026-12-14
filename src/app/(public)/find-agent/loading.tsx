import e from "../_components/editorial.module.css";
import s from "./directory.module.css";

export default function FindAgentLoading() {
  return (
    <div className={e.page} role="status">
      <span className="sr-only">Loading agent directory</span>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className={s.copy}>
            <p className={e.kicker}>Agent directory</p>
            <h1>
              Find a <em>local agent.</em>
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
