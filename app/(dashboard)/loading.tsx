import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="loading-workspace" aria-busy="true" aria-label="Loading workspace">
      <Skeleton className="loading-line loading-title" />
      <Skeleton className="loading-line" />
      <Skeleton className="loading-line" />
    </div>
  );
}
