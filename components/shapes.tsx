// Amplo brand shapes — the same SVGs as the brand toolkit (Design System → Shapes, and the Figma kit).
// Drawn in currentColor: set the colour with a class such as .deco-violet / .deco-coral / .deco-sun.
// Decorative only: hidden from screen readers and never clickable.

const SHAPES: Record<string, { viewBox: string; body: string }> = {
  waves: {
    viewBox: "0 0 400 400",
    body: `<path d="M349.2,236.5 A124,124 0 0 0 236.5,349.2 L280.3,353.0 A80,80 0 0 1 353.0,280.3 Z M341.3,146.8 A214,214 0 0 0 146.8,341.3 L190.6,345.2 A170,170 0 0 1 345.2,190.6 Z M333.5,57.2 A304,304 0 0 0 57.2,333.5 L101.0,337.3 A260,260 0 0 1 337.3,101.0 Z" fill="currentColor"/>`,
  },
  "wave-rings": {
    viewBox: "0 0 400 400",
    body: `<circle cx="200" cy="200" r="40" fill="none" stroke="currentColor" stroke-width="22"/><circle cx="200" cy="200" r="95" fill="none" stroke="currentColor" stroke-width="22"/><circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" stroke-width="22"/>`,
  },
  broadcast: {
    viewBox: "0 0 400 400",
    body: `<circle cx="200" cy="200" r="32" fill="currentColor"/><path d="M260.8,260.8 A86,86 0 0 0 260.8,139.2 L242.4,157.6 A60,60 0 0 1 242.4,242.4 Z M139.2,139.2 A86,86 0 0 0 139.2,260.8 L157.6,242.4 A60,60 0 0 1 157.6,157.6 Z M299.7,299.7 A141,141 0 0 0 299.7,100.3 L281.3,118.7 A115,115 0 0 1 281.3,281.3 Z M100.3,100.3 A141,141 0 0 0 100.3,299.7 L118.7,281.3 A115,115 0 0 1 118.7,118.7 Z" fill="currentColor"/>`,
  },
  "blob-1": {
    viewBox: "0 0 400 400",
    body: `<path d="M370.0,200.0 C370.5,234.9 334.4,277.4 306.1,306.1 C277.7,334.7 235.1,372.2 200.0,372.0 C164.9,371.8 123.3,333.3 95.3,304.7 C67.3,276.0 32.5,235.4 32.0,200.0 C31.5,164.6 64.5,121.5 92.5,92.5 C120.5,63.5 164.9,25.3 200.0,26.0 C235.1,26.7 274.9,67.8 303.2,96.8 C331.6,125.8 369.5,165.1 370.0,200.0 Z" fill="currentColor"/>`,
  },
  "blob-2": {
    viewBox: "0 0 400 400",
    body: `<path d="M360.0,200.0 C364.3,240.6 359.5,289.9 334.8,313.1 C310.2,336.4 252.7,336.9 212.2,339.5 C171.7,342.1 119.0,349.8 92.0,328.7 C65.1,307.6 55.0,253.4 50.6,213.1 C46.1,172.8 42.3,112.0 65.2,86.9 C88.1,61.8 147.3,65.4 188.0,62.5 C228.7,59.7 280.6,46.9 309.3,69.8 C337.9,92.7 355.7,159.4 360.0,200.0 Z" fill="currentColor"/>`,
  },
  "blob-3": {
    viewBox: "0 0 400 400",
    body: `<path d="M376.0,200.0 C367.5,234.3 321.7,280.0 290.0,307.2 C258.3,334.5 223.4,362.2 185.7,363.4 C148.0,364.6 84.6,345.8 63.6,314.4 C42.7,283.1 53.7,217.6 60.2,175.3 C66.6,133.1 72.7,80.8 102.5,60.7 C132.3,40.7 199.1,48.3 238.8,55.1 C278.6,61.9 318.0,77.2 340.9,101.3 C363.8,125.5 384.5,165.7 376.0,200.0 Z" fill="currentColor"/>`,
  },
  squiggle: {
    viewBox: "0 0 420 400",
    body: `<path d="M30,200 q30,-70 60,0 q30,70 60,0 q30,-70 60,0 q30,70 60,0 q30,-70 60,0 q30,70 60,0 " fill="none" stroke="currentColor" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  sparkle: {
    viewBox: "0 0 400 400",
    body: `<path d="M200,40 C214,150 250,186 360,200 C250,214 214,250 200,360 C186,250 150,214 40,200 C150,186 186,150 200,40 Z" fill="currentColor"/>`,
  },
  burst: {
    viewBox: "0 0 400 400",
    body: `<line x1="270.0" y1="200.0" x2="360.0" y2="200.0" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="249.5" y1="249.5" x2="313.1" y2="313.1" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="200.0" y1="270.0" x2="200.0" y2="360.0" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="150.5" y1="249.5" x2="86.9" y2="313.1" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="130.0" y1="200.0" x2="40.0" y2="200.0" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="150.5" y1="150.5" x2="86.9" y2="86.9" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="200.0" y1="130.0" x2="200.0" y2="40.0" stroke="currentColor" stroke-width="30" stroke-linecap="round"/><line x1="249.5" y1="150.5" x2="313.1" y2="86.9" stroke="currentColor" stroke-width="30" stroke-linecap="round"/>`,
  },
  stack: {
    viewBox: "0 0 400 400",
    body: `<rect x="70" y="110" width="260" height="54" rx="27" fill="currentColor" opacity="1.0"/><rect x="90" y="180" width="220" height="54" rx="27" fill="currentColor" opacity="1.0"/><rect x="110" y="250" width="180" height="54" rx="27" fill="currentColor" opacity="1.0"/>`,
  },
  "half-circle": { viewBox: "0 0 400 400", body: `<path d="M40,280 A160,160 0 0 1 360,280 Z" fill="currentColor"/>` },
  dots: {
    viewBox: "0 0 400 400",
    body: `<circle cx="40" cy="40" r="12" fill="currentColor"/><circle cx="40" cy="104" r="12" fill="currentColor"/><circle cx="40" cy="168" r="12" fill="currentColor"/><circle cx="40" cy="232" r="12" fill="currentColor"/><circle cx="40" cy="296" r="12" fill="currentColor"/><circle cx="40" cy="360" r="12" fill="currentColor"/><circle cx="104" cy="40" r="12" fill="currentColor"/><circle cx="104" cy="104" r="12" fill="currentColor"/><circle cx="104" cy="168" r="12" fill="currentColor"/><circle cx="104" cy="232" r="12" fill="currentColor"/><circle cx="104" cy="296" r="12" fill="currentColor"/><circle cx="104" cy="360" r="12" fill="currentColor"/><circle cx="168" cy="40" r="12" fill="currentColor"/><circle cx="168" cy="104" r="12" fill="currentColor"/><circle cx="168" cy="168" r="12" fill="currentColor"/><circle cx="168" cy="232" r="12" fill="currentColor"/><circle cx="168" cy="296" r="12" fill="currentColor"/><circle cx="168" cy="360" r="12" fill="currentColor"/><circle cx="232" cy="40" r="12" fill="currentColor"/><circle cx="232" cy="104" r="12" fill="currentColor"/><circle cx="232" cy="168" r="12" fill="currentColor"/><circle cx="232" cy="232" r="12" fill="currentColor"/><circle cx="232" cy="296" r="12" fill="currentColor"/><circle cx="232" cy="360" r="12" fill="currentColor"/><circle cx="296" cy="40" r="12" fill="currentColor"/><circle cx="296" cy="104" r="12" fill="currentColor"/><circle cx="296" cy="168" r="12" fill="currentColor"/><circle cx="296" cy="232" r="12" fill="currentColor"/><circle cx="296" cy="296" r="12" fill="currentColor"/><circle cx="296" cy="360" r="12" fill="currentColor"/><circle cx="360" cy="40" r="12" fill="currentColor"/><circle cx="360" cy="104" r="12" fill="currentColor"/><circle cx="360" cy="168" r="12" fill="currentColor"/><circle cx="360" cy="232" r="12" fill="currentColor"/><circle cx="360" cy="296" r="12" fill="currentColor"/><circle cx="360" cy="360" r="12" fill="currentColor"/>`,
  },
  arch: { viewBox: "0 0 400 400", body: `<path d="M80,370 V200 A120,120 0 0 1 320,200 V370 Z" fill="currentColor"/>` },
  pill: { viewBox: "0 0 400 400", body: `<rect x="40" y="140" width="320" height="120" rx="60" fill="currentColor"/>` },
};

export type ShapeName =
  | "waves"
  | "wave-rings"
  | "broadcast"
  | "blob-1"
  | "blob-2"
  | "blob-3"
  | "squiggle"
  | "sparkle"
  | "burst"
  | "stack"
  | "half-circle"
  | "dots"
  | "arch"
  | "pill";

export function Shape({
  name,
  className,
  style,
}: {
  name: ShapeName;
  className?: string;
  style?: React.CSSProperties;
}) {
  const s = SHAPES[name];
  return (
    <svg
      viewBox={s.viewBox}
      className={`deco ${className ?? ""}`}
      style={style}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: s.body }}
    />
  );
}

/** Landing, sign-in and invite pages: big waves bottom-right, a coral blob top-left, one sun sparkle. */
export function AuthDecor() {
  return (
    <>
      <Shape name="blob-2" className="deco-coral auth-blob" />
      <Shape name="waves" className="deco-violet auth-waves" />
      <Shape name="sparkle" className="deco-sun auth-sparkle" />
    </>
  );
}

/** Onboarding: waves at the foot of the step list (desktop), a sun blob in the corner, a small sparkle. */
export function OnboardDecor() {
  return (
    <>
      <Shape name="waves" className="deco-violet onboard-waves" />
      <Shape name="blob-3" className="deco-sun onboard-blob" />
      <Shape name="sparkle" className="deco-coral onboard-sparkle" />
    </>
  );
}

/** Empty states: a small cluster of brand shapes above the message ("Nothing scheduled yet…"). */
export function EmptyState({
  children,
  tone = "violet",
}: {
  children: React.ReactNode;
  tone?: "violet" | "coral" | "sun";
}) {
  const blob = tone === "coral" ? "deco-sun" : tone === "sun" ? "deco-coral" : "deco-coral";
  const waves = tone === "coral" ? "deco-coral" : tone === "sun" ? "deco-sun" : "deco-violet";
  return (
    <div className="empty empty-art">
      <span className="empty-cluster" aria-hidden="true">
        <Shape name="blob-1" className={`${blob} empty-blob`} />
        <Shape name="waves" className={`${waves} empty-waves`} />
        <Shape name="sparkle" className="deco-sun deco-twinkle empty-sparkle" />
      </span>
      <div>{children}</div>
    </div>
  );
}
