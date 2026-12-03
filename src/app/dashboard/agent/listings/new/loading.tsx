import { Skeleton } from '@/components/ui/skeleton';

export default function NewAgentListingLoading() {
  return (
    <div
      className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
      aria-busy="true"
      aria-label="Loading eligible properties"
    >
      <Skeleton className="h-3 w-64" />
      <Skeleton className="mt-4 h-8 w-80 max-w-full" />
      <Skeleton className="mt-2 h-4 w-[34rem] max-w-full" />
      <Skeleton className="mt-5 h-[150px] w-full rounded-xl" />
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="space-y-3">
          <Skeleton className="h-10 w-72 max-w-full" />
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="flex gap-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <Skeleton className="h-24 w-36 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-3">
                <Skeleton className="h-4 w-52 max-w-full" />
                <Skeleton className="h-3 w-72 max-w-full" />
                <Skeleton className="h-6 w-full max-w-sm" />
                <Skeleton className="ml-auto h-9 w-28" />
              </div>
            </div>
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
