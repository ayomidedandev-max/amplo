import Link from "next/link";
import { nowMs } from "@/lib/local-time";
import { getFavorites } from "@/lib/favorites";
import { getHashtagData } from "@/lib/hashtags";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { ComposeForm, type ComposeInitial } from "./compose-form";

export const metadata = { title: "New post" };
// Publishing waits for Instagram to process the photo.
export const maxDuration = 60;

export default async function Compose({ searchParams }: PageProps<"/compose">) {
  const params = await searchParams;
  const editId = typeof params.edit === "string" ? params.edit : null;
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const [favorites, hashtags] = await Promise.all([
    getFavorites(user.id, org.id, org.timezone),
    getHashtagData(org.id),
  ]);
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, username, platform")
    .eq("organization_id", org.id)
    .in("platform", ["instagram", "linkedin"])
    .in("status", ["connected", "expiring"])
    .order("created_at");

  if (!accounts || accounts.length === 0) {
    return (
      <div className="page">
        <h1>New post</h1>
        <section className="card stack" style={{ maxWidth: 520 }}>
          <p>Connect an Instagram or LinkedIn account before you post.</p>
          <Link className="button" href="/onboarding/connect" style={{ justifySelf: "start" }}>
            Connect an account
          </Link>
        </section>
      </div>
    );
  }
  // Editing a scheduled post: load what it has now.
  let initial: ComposeInitial | undefined;
  if (editId) {
    const { data: post } = await supabase
      .from("posts")
      .select(
        "id, caption, status, scheduled_at, deleted_at, event_id, post_variants(social_account_id), media(id, public_url, width, height, position)",
      )
      .eq("id", editId)
      .eq("organization_id", org.id)
      .maybeSingle();
    if (!post || post.deleted_at || !["scheduled", "draft"].includes(post.status)) {
      return (
        <div className="page">
          <h1>Edit post</h1>
          <section className="card stack" style={{ maxWidth: 520 }}>
            <p>This post can&apos;t be edited. It may have already been published or deleted.</p>
            <Link className="button secondary" href="/home" style={{ justifySelf: "start" }}>
              Back to Home
            </Link>
          </section>
        </div>
      );
    }
    initial = {
      postId: post.id,
      caption: post.caption,
      accountIds: (post.post_variants as { social_account_id: string }[]).map((v) => v.social_account_id),
      scheduledLocal: localTime(
        post.scheduled_at && new Date(post.scheduled_at).getTime() > nowMs() + 5 * 60 * 1000
          ? post.scheduled_at
          : new Date(nowMs() + 60 * 60 * 1000).toISOString(),
        org.timezone,
      ),
      eventId: post.event_id,
      isDraft: post.status === "draft",
      photos: [...(post.media as { id: string; public_url: string; width: number; height: number; position: number }[])]
        .sort((a, b) => a.position - b.position)
        .map((m) => ({ id: m.id, url: m.public_url, ratio: m.width / m.height })),
    };
  }

  return (
    <ComposeForm
      initial={initial}
      accounts={accounts as { id: string; username: string; platform: string }[]}
      timeZone={org.timezone}
      minLocal={localNow(org.timezone)}
      favorites={favorites}
      hashtagSets={hashtags.sets}
      frequentTags={hashtags.frequent}
    />
  );
}

/** Current wall-clock time in the workspace's zone, as "YYYY-MM-DDTHH:mm" for the date picker. */
function localNow(timeZone: string) {
  return localTime(new Date().toISOString(), timeZone);
}

function localTime(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
