import { LoadingLabel, SkeletonCard, SkeletonHead } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="page">
      <LoadingLabel what="the event" />
      <SkeletonHead />
      <SkeletonCard rows={5} thumb />
    </div>
  );
}
