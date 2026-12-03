import { Skeleton } from '@/components/ui/skeleton';

export default function AgentListingsLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading listings">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-32" />
        </div>
      </div>
      <Skeleton className="h-[86px] w-full rounded-xl" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[142px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-12 w-full" />
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <Skeleton className="h-10 rounded-b-none" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
            <Skeleton className="h-14 w-[74px] rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-52 max-w-full" />
              <Skeleton className="h-3 w-36" />
            </div>
            <Skeleton className="hidden h-7 w-28 sm:block" />
            <Skeleton className="hidden h-7 w-24 md:block" />
            <Skeleton className="h-8 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
