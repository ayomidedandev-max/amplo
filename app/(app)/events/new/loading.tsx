import { Bone, LoadingLabel, SkeletonHead } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="page">
      <LoadingLabel what="the event form" />
      <SkeletonHead button={false} />
      <section className="card stack" style={{ maxWidth: 620 }} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="stack-sm">
            <Bone w={100} />
            <Bone h={44} r={10} />
          </div>
        ))}
        <Bone h={120} r={12} />
      </section>
    </div>
  );
}
