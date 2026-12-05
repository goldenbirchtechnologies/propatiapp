export default function FindAgentLoading() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-muted/20">
        <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 md:py-14 lg:px-8">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          <div className="mt-4 h-12 max-w-2xl animate-pulse rounded bg-muted" />
          <div className="mt-4 h-5 max-w-xl animate-pulse rounded bg-muted" />
          <div className="mt-8 h-20 animate-pulse rounded-[var(--radius-card)] border border-border bg-card" />
        </div>
      </section>
      <div className="mx-auto grid max-w-[1360px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:px-8">
        <div className="hidden h-[32rem] animate-pulse rounded-[var(--radius-card)] border border-border bg-card lg:block" />
        <div>
          <div className="h-9 w-72 animate-pulse rounded bg-muted" />
          <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
          <div className="mt-8 grid gap-5 xl:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-[30rem] animate-pulse rounded-[var(--radius-card)] border border-border bg-card"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
