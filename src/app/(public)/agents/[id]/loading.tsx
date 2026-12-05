export default function AgentProfileLoading() {
  return (
    <div className="bg-background">
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="h-4 w-44 animate-pulse rounded bg-muted" />
      </div>
      <section className="border-y border-border bg-muted/20">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row lg:px-8">
          <div className="size-24 animate-pulse rounded-full bg-muted md:size-28" />
          <div className="flex-1">
            <div className="h-5 w-48 animate-pulse rounded bg-muted" />
            <div className="mt-4 h-12 w-80 max-w-full animate-pulse rounded bg-muted" />
            <div className="mt-3 h-5 w-56 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </section>
      <div className="mx-auto grid max-w-[1360px] gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:px-8">
        <div className="space-y-6">
          <div className="h-36 animate-pulse rounded-[var(--radius-card)] border border-border bg-card" />
          <div className="h-52 animate-pulse rounded-[var(--radius-card)] border border-border bg-card" />
          <div className="h-72 animate-pulse rounded-[var(--radius-card)] border border-border bg-card" />
        </div>
        <div className="h-[34rem] animate-pulse rounded-[var(--radius-card)] border border-border bg-card" />
      </div>
    </div>
  );
}
