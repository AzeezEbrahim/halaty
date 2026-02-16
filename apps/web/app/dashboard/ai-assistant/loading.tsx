import { Skeleton } from "@workspace/ui/components/skeleton";

export default function AIAssistantLoading() {
  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Sidebar skeleton */}
      <div className="hidden md:flex w-72 shrink-0 flex-col border-e bg-muted/30">
        <div className="flex items-center justify-between p-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
        <div className="border-t" />
        <div className="p-2 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="px-3 py-2 space-y-1">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
      </div>

      {/* Main area skeleton */}
      <div className="flex flex-1 flex-col min-w-0">
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <div className="flex-1 space-y-1">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-8 w-36 rounded-md" />
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>

        <div className="border-t p-4">
          <div className="mx-auto max-w-3xl flex gap-2">
            <Skeleton className="h-11 flex-1 rounded-md" />
            <Skeleton className="h-11 w-11 rounded-md" />
          </div>
        </div>
      </div>
    </div>
  );
}
