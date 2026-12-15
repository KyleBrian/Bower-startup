import { Skeleton } from "@/components/ui/skeleton"

export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      aria-busy="true"
      className="dashboard-page-enter space-y-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-4 w-64" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="space-y-3 bg-card px-4 py-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-28 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-7">
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-24" />
            </div>
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 border-b border-border/50 py-3">
                <Skeleton className="size-8 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-40 max-w-full" />
                  <Skeleton className="h-3 w-56 max-w-full" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </section>
          <section className="space-y-4">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-40 w-full rounded-lg" />
          </section>
        </div>

        <div className="min-w-0 space-y-7">
          <section className="space-y-4">
            <Skeleton className="h-5 w-28" />
            <div className="flex items-center gap-5">
              <Skeleton className="size-24 rounded-full" />
              <div className="flex-1 space-y-3">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
          </section>
          <section className="space-y-4">
            <Skeleton className="h-5 w-24" />
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-3 w-full" />
            ))}
          </section>
        </div>
      </div>
      <span className="sr-only">Loading your portfolio overview…</span>
    </div>
  )
}
