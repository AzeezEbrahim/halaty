import { Skeleton } from "@workspace/ui/components/skeleton";

export default function AIAssistantLoading() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4 lg:p-6">
      <div className="flex flex-col items-center gap-4 text-center max-w-lg">
        <Skeleton className="h-20 w-20 rounded-full" />
        <Skeleton className="h-6 w-28 rounded-full" />
        <div className="space-y-2 w-full">
          <Skeleton className="h-8 w-48 mx-auto" />
          <Skeleton className="h-4 w-64 mx-auto" />
        </div>
        <Skeleton className="h-4 w-80 mx-auto" />
      </div>
      <div className="w-full max-w-lg rounded-lg border bg-card p-6 space-y-4">
        <Skeleton className="h-5 w-32" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-4 w-4 shrink-0" />
            <Skeleton className="h-4 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
