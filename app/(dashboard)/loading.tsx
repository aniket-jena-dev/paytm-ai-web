import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-content overview-skeleton" role="status" aria-label="Loading workspace">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-32" />
      <Skeleton className="h-44" />
    </div>
  );
}
