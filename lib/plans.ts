// What each plan includes. The website's plan cards (app/page.tsx) must say the same.
export type PlanId = "free" | "pro" | "team";

const NONE = Infinity; // no limit

export type Limits = {
  /** Workspaces one person can own. */
  workspaces: number;
  /** Per workspace. */
  accounts: number;
  teammates: number; // not counting the owner
  scheduled: number;
  events: number; // upcoming ones
  hashtagSets: number;
  /** Shared by all the owner's workspaces. */
  storageGb: number;
  aiCaptions: number; // a month
  studioPlans: number; // a month
  keepDeletedDays: number;
};

export const PLAN_ORDER: PlanId[] = ["free", "pro", "team"];
export const PLAN_NAME: Record<PlanId, string> = { free: "Free", pro: "Pro", team: "Team" };

export const PLAN_LIMITS: Record<PlanId, Limits> = {
  free: {
    workspaces: 2,
    accounts: 3,
    teammates: 2,
    scheduled: 10,
    events: 1,
    hashtagSets: 3,
    storageGb: 1,
    aiCaptions: 0,
    studioPlans: 0,
    keepDeletedDays: 7,
  },
  pro: {
    workspaces: 3,
    accounts: 10,
    teammates: 10,
    scheduled: NONE,
    events: NONE,
    hashtagSets: NONE,
    storageGb: 10,
    aiCaptions: 100,
    studioPlans: 5,
    keepDeletedDays: 30,
  },
  team: {
    workspaces: 5,
    accounts: 25,
    teammates: NONE,
    scheduled: NONE,
    events: NONE,
    hashtagSets: NONE,
    storageGb: 50,
    aiCaptions: 500,
    studioPlans: 20,
    keepDeletedDays: 30,
  },
};

export type Limited = Exclude<keyof Limits, "keepDeletedDays">;

const s = (n: number) => (n === 1 ? "" : "s");
const COVERS: Record<Limited, (n: number) => string> = {
  workspaces: (n) => `${n} workspace${s(n)}`,
  accounts: (n) => `${n} account${s(n)} in each workspace`,
  teammates: (n) => `the owner plus ${n} teammate${s(n)}`,
  scheduled: (n) => `${n} scheduled post${s(n)} at a time`,
  events: (n) => `${n} upcoming event${s(n)} at a time`,
  hashtagSets: (n) => `${n} saved hashtag set${s(n)}`,
  storageGb: (n) => `${n} GB of photos and videos`,
  aiCaptions: (n) => `${n} AI captions a month`,
  studioPlans: (n) => `${n} Campaign Studio+ plans a month`,
};
const MORE: Record<Limited, (n: number) => string> = {
  ...COVERS,
  teammates: (n) => `${n} teammates`,
  storageGb: (n) => `${n} GB`,
  workspaces: (n) => `${n}`,
  accounts: (n) => `${n}`,
};
const WAY_OUT: Record<Limited, string> = {
  workspaces: "Delete one you don't use",
  accounts: "Disconnect one you don't use",
  teammates: "Remove someone or cancel an invite",
  scheduled: "Wait for one to go out",
  events: "Wait until one is over",
  hashtagSets: "Delete one you don't use",
  storageGb: "Delete some you don't need",
  aiCaptions: "They reset on the 1st",
  studioPlans: "They reset on the 1st",
};

/** The next plan up that allows more of this, if there is one. */
function nextPlan(plan: PlanId, what: Limited): PlanId | null {
  return (
    PLAN_ORDER.slice(PLAN_ORDER.indexOf(plan) + 1).find((p) => PLAN_LIMITS[p][what] > PLAN_LIMITS[plan][what]) ?? null
  );
}

/** What to tell someone who has reached a limit: what the plan covers, and both ways forward. */
export function limitMessage(plan: PlanId, what: Limited): string {
  const limit = PLAN_LIMITS[plan][what];
  const up = nextPlan(plan, what);
  if (limit === 0 && up)
    return `${what === "aiCaptions" ? "AI captions come" : "Campaign Studio+ comes"} with the ${PLAN_NAME[up]} plan.`;
  const more = up ? PLAN_LIMITS[up][what] : 0;
  const upgrade = up ? `, or move to ${PLAN_NAME[up]} for ${more === NONE ? "unlimited" : MORE[what](more)}` : "";
  return `The ${PLAN_NAME[plan]} plan covers ${COVERS[what](limit)}. ${WAY_OUT[what]}${upgrade}.`;
}
