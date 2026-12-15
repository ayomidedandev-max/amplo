import { LoadingLabel, SkeletonCard, SkeletonHead } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="page">
      <LoadingLabel what="your account" />
      <SkeletonHead button={false} />
      <SkeletonCard rows={3} thumb />
      <SkeletonCard rows={2} />
    </div>
  );
}
