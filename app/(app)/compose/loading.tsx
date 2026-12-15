import { Bone, LoadingLabel, SkeletonHead } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="page">
      <LoadingLabel what="the composer" />
      <SkeletonHead sub={false} />
      <section className="card stack" aria-hidden="true">
        <Bone w={90} />
        <div className="row-start" style={{ gap: 10 }}>
          <Bone w={150} h={48} r={10} />
          <Bone w={150} h={48} r={10} />
        </div>
        <Bone w={70} />
        <Bone h={140} r={12} />
        <Bone w={80} />
        <Bone h={110} r={10} />
        <Bone w={90} />
        <Bone h={44} r={10} />
      </section>
    </div>
  );
}
