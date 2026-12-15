import { Bone, LoadingLabel, SkeletonCard, SkeletonHead } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="page">
      <LoadingLabel what="Home" />
      <SkeletonHead />
      <div className="bone-avatars" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="stack-sm" style={{ justifyItems: "center" }}>
            <Bone w={56} h={56} r={999} />
            <Bone w={64} h={10} />
          </div>
        ))}
      </div>
      <SkeletonCard rows={2} thumb />
      <SkeletonCard rows={3} thumb />
    </div>
  );
}
