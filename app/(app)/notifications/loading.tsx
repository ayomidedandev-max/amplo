import { LoadingLabel, SkeletonCard, SkeletonHead } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="page">
      <LoadingLabel what="notifications" />
      <SkeletonHead button={false} />
      <SkeletonCard rows={3} thumb />
      <SkeletonCard rows={2} />
    </div>
  );
}
