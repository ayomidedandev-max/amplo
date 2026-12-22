import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { limitsOn, planOfWorkspace, usageOf } from "@/lib/limits";
import { PLAN_LIMITS, PLAN_NAME, type Limited } from "@/lib/plans";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Plan and usage" };

const HERE: [Limited, string][] = [
  ["accounts", "Connected accounts"],
  ["teammates", "Teammates and invites"],
  ["scheduled", "Scheduled posts"],
  ["events", "Upcoming events"],
  ["hashtagSets", "Hashtag sets"],
];
const SHARED: [Limited, string][] = [
  ["workspaces", "Workspaces"],
  ["storageGb", "Photos and videos"],
  ["aiCaptions", "AI captions this month"],
  ["studioPlans", "Campaign Studio+ this month"],
];

const gb = (n: number) => (n === 0 ? "0" : n < 0.1 ? "under 0.1" : n.toFixed(1));

/** What the plan covers and how much is used. Hidden until plan limits are switched on. */
export default async function PlanPage() {
  const { user, org } = await requireWorkspace();
  if (!limitsOn()) redirect("/account");
  const { plan, ownerId } = await planOfWorkspace(org.id);
  const limits = PLAN_LIMITS[plan];
  const isOwner = ownerId === user.id;

  const rows = async (list: [Limited, string][]) =>
    Promise.all(
      list
        .filter(([what]) => limits[what] > 0)
        .map(async ([what, label]) => ({
          what,
          label,
          used: await usageOf(what, org.id, ownerId),
          limit: limits[what],
        })),
    );
  const [here, shared] = await Promise.all([rows(HERE), isOwner ? rows(SHARED) : Promise.resolve([])]);

  const table = (items: Awaited<ReturnType<typeof rows>>) => (
    <ul className="usage">
      {items.map((r) => {
        const pct = r.limit === Infinity ? 0 : Math.min(100, (r.used / r.limit) * 100);
        const used = r.what === "storageGb" ? gb(r.used) : r.used;
        return (
          <li key={r.what}>
            <span className="usage-line">
              <span>{r.label}</span>
              <b>
                {r.limit === Infinity
                  ? `${used} · no limit`
                  : `${used} of ${r.limit}${r.what === "storageGb" ? " GB" : ""}`}
              </b>
            </span>
            {r.limit !== Infinity && (
              <span className={`usage-bar${pct >= 100 ? " full" : ""}`} aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <Link href="/account" className="back-link">
        <ArrowLeft aria-hidden="true" /> Workspaces
      </Link>
      <header className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <h1>Plan and usage</h1>
          <p className="muted">
            {org.name} is on the {PLAN_NAME[plan]} plan.
          </p>
        </div>
      </header>
      <section className="card stack">
        <h2>This workspace</h2>
        {table(here)}
      </section>
      {isOwner ? (
        <section className="card stack">
          <div className="stack-sm" style={{ gap: 4 }}>
            <h2>All your workspaces</h2>
            <p className="small muted">Shared by every workspace you own.</p>
          </div>
          {table(shared)}
        </section>
      ) : (
        <p className="small muted">The plan belongs to this workspace&apos;s owner. Ask them if you need more room.</p>
      )}
    </div>
  );
}
