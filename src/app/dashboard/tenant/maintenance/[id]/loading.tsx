export default function LoadingMaintenanceTicket() {
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6" aria-label="Loading maintenance request">
      <div className="h-4 w-48 animate-pulse rounded bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" />
      <div className="h-10 w-2/3 animate-pulse rounded bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800 lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800" />
      </div>
    </div>
  );
}
