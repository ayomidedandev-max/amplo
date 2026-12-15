// Grey placeholder blocks shown while a page loads, laid out like the real page (wireframe-style).
import type { CSSProperties } from "react";

export function Bone({
  w = "100%",
  h = 14,
  r = 6,
  style,
}: {
  w?: number | string;
  h?: number;
  r?: number;
  style?: CSSProperties;
}) {
  return <span className="bone" style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden="true" />;
}

export function SkeletonCard({
  rows = 3,
  title = true,
  thumb = false,
}: {
  rows?: number;
  title?: boolean;
  thumb?: boolean;
}) {
  return (
    <section className="card stack-sm" aria-hidden="true">
      {title && <Bone w={140} h={18} />}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="bone-row">
          {thumb && <Bone w={48} h={48} r={10} />}
          <div className="bone-lines">
            <Bone w={`${70 - ((i * 13) % 30)}%`} />
            <Bone w={`${40 + ((i * 17) % 25)}%`} h={11} />
          </div>
        </div>
      ))}
    </section>
  );
}

export function SkeletonHead({ button = true, sub = true }: { button?: boolean; sub?: boolean }) {
  return (
    <header className="page-head" aria-hidden="true">
      <div className="stack-sm" style={{ flex: 1 }}>
        <Bone w={220} h={28} r={8} />
        {sub && <Bone w={300} h={13} style={{ maxWidth: "80%" }} />}
      </div>
      {button && <Bone w={120} h={44} r={10} />}
    </header>
  );
}

/** Screen-reader text so the wait is announced. */
export function LoadingLabel({ what = "page" }: { what?: string }) {
  return (
    <p className="visually-hidden" role="status">
      Loading {what}…
    </p>
  );
}
