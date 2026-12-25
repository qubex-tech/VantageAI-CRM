export function PageLoadingSkeleton() {
  return (
    <div className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-8 md:pt-8 animate-in fade-in duration-200">
      <div className="mb-8">
        <div className="h-8 w-40 rounded bg-vantage-border animate-pulse mb-2" />
        <div className="h-4 w-72 max-w-full rounded bg-vantage-surface animate-pulse" />
      </div>

      <div className="space-y-4">
        <div className="h-12 w-full rounded-[14px] border border-vantage-border bg-white animate-pulse" />
        <div className="h-24 w-full rounded-[14px] border border-vantage-border bg-white animate-pulse" />
        <div className="h-28 w-full rounded-[14px] border border-vantage-border bg-white animate-pulse" />
        <div className="h-28 w-full rounded-[14px] border border-vantage-border bg-white animate-pulse" />
      </div>
    </div>
  )
}
