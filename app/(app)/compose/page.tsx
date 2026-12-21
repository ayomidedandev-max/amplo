import { aiCaptionsOn } from "@/lib/config";
import Link from "next/link";
import { nowMs } from "@/lib/local-time";
import { getFavorites } from "@/lib/favorites";
import { getHashtagData } from "@/lib/hashtags";
import { createClient } from "@/lib/supabase/server";
import type { TikTokInitial } from "./tiktok-panel";
import { requireWorkspace } from "@/lib/workspace";
import { ComposeForm, type ComposeInitial, type LibraryPick } from "./compose-form";

export const metadata = { title: "New post" };
// Publishing waits for Instagram to process the photo.
export const maxDuration = 60;

export default async function Compose({ searchParams }: PageProps<"/compose">) {
  const params = await searchParams;
  const editId = typeof params.edit === "string" ? params.edit : null;
  const eventParam = typeof params.event === "string" && /^[0-9a-f-]{36}$/i.test(params.event) ? params.event : null;
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const [favorites, hashtags] = await Promise.all([
    getFavorites(user.id, org.id, org.timezone),
    getHashtagData(org.id),
  ]);
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, username, platform, avatar_url")
    .eq("organization_id", org.id)
    .in("platform", ["instagram", "linkedin", "tiktok"])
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
        "id, caption, status, scheduled_at, deleted_at, event_id, format, collaborators, user_tags, tiktok_settings, post_variants(social_account_id, caption), media(id, public_url, width, height, position, kind, duration_seconds)",
      )
      .eq("id", editId)
      .eq("organization_id", org.id)
      .maybeSingle();
    if (!post || post.deleted_at || !["scheduled", "draft", "failed"].includes(post.status)) {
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
    type M = {
      id: string;
      public_url: string;
      width: number;
      height: number;
      position: number;
      kind: string;
      duration_seconds: number | null;
    };
    const media = (post.media ?? []) as M[];
    const { data: companion } = await supabase.from("posts").select("id").eq("parent_post_id", post.id).limit(1);
    initial = {
      postId: post.id,
      caption: post.caption,
      accountIds: (post.post_variants as { social_account_id: string }[]).map((v) => v.social_account_id),
      // Captions that were changed for one platform only.
      perPlatform: Object.fromEntries(
        (post.post_variants as { social_account_id: string; caption: string | null }[])
          .filter((v) => v.caption !== null && v.caption !== post.caption)
          .map((v) => [
            accounts?.find((a) => a.id === v.social_account_id)?.platform ?? "",
            { own: v.caption as string, tags: true },
          ])
          .filter(([p]) => p),
      ),
      scheduledLocal: localTime(
        post.scheduled_at && new Date(post.scheduled_at).getTime() > nowMs() + 5 * 60 * 1000
          ? post.scheduled_at
          : new Date(nowMs() + 60 * 60 * 1000).toISOString(),
        org.timezone,
      ),
      eventId: post.event_id,
      isDraft: post.status === "draft",
      isFailed: post.status === "failed",
      format: post.format as "feed" | "reel" | "story",
      collaborators: (post.collaborators as string[]) ?? [],
      tiktokSettings: (post.tiktok_settings as TikTokInitial) ?? null,
      userTags: (post.user_tags as string[]) ?? [],
      alsoStory: Boolean(companion?.length),
      photos: media
        .filter((m) => m.kind !== "video")
        .sort((a, b) => a.position - b.position)
        .map((m) => ({ id: m.id, url: m.public_url, ratio: m.width / m.height })),
      video: (() => {
        const v = media.find((m) => m.kind === "video");
        return v
          ? {
              id: v.id,
              url: v.public_url,
              width: v.width ?? 0,
              height: v.height ?? 0,
              duration: v.duration_seconds ?? 0,
            }
          : null;
      })(),
    };
  }

  // Usernames tagged or added as collaborators before, most used first, to suggest while typing.
  const { data: tagRows } = await supabase
    .from("posts")
    .select("collaborators, user_tags")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(300);
  const handleCount = new Map<string, number>();
  for (const r of tagRows ?? [])
    for (const u of [...((r.collaborators as string[]) ?? []), ...((r.user_tags as string[]) ?? [])])
      handleCount.set(u, (handleCount.get(u) ?? 0) + 1);
  const knownHandles = [...handleCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([u]) => u)
    .slice(0, 50);

  // From an event's "Add a post": link the new post to it (only if it's this workspace's event).
  let eventId: string | null = null;
  if (!initial && eventParam) {
    const { data: ev } = await supabase
      .from("events")
      .select("id")
      .eq("id", eventParam)
      .eq("organization_id", org.id)
      .maybeSingle();
    eventId = ev?.id ?? null;
  }

  // From the Library: "Use in a post" arrives with ?media=<id>,<id>.
  let fromLibrary: LibraryPick | undefined;
  const mediaIds =
    !initial && typeof params.media === "string"
      ? params.media
          .split(",")
          .filter((x) => /^[0-9a-f-]{36}$/i.test(x))
          .slice(0, 10)
      : [];
  if (mediaIds.length) {
    const { data: rows } = await supabase
      .from("media")
      .select("id, public_url, width, height, kind, duration_seconds")
      .eq("organization_id", org.id)
      .in("id", mediaIds);
    const ordered = mediaIds.map((id) => (rows ?? []).find((r) => r.id === id)).filter((r) => !!r);
    const vid = ordered.find((r) => r.kind === "video");
    fromLibrary = vid
      ? {
          photos: [],
          video: {
            id: vid.id,
            url: vid.public_url,
            width: vid.width ?? 0,
            height: vid.height ?? 0,
            duration: Number(vid.duration_seconds ?? 0),
          },
        }
      : {
          photos: ordered.map((r) => ({
            id: r.id,
            url: r.public_url,
            ratio: r.width && r.height ? r.width / r.height : 1,
          })),
          video: null,
        };
  }

  // From the calendar: "Plan a post for <day>" opens the composer set to schedule on that day.
  let plannedLocal: string | undefined;
  const asked = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : null;
  if (!initial && asked) {
    const now = localNow(org.timezone); // "YYYY-MM-DDTHH:mm"
    const today = now.slice(0, 10);
    if (asked > today) plannedLocal = `${asked}T09:00`;
    else if (asked === today) {
      const nextHour = Math.min(23, Number(now.slice(11, 13)) + 1);
      plannedLocal = `${today}T${String(nextHour).padStart(2, "0")}:00`;
    }
  }

  return (
    <ComposeForm
      initial={initial}
      plannedLocal={plannedLocal}
      fromLibrary={fromLibrary}
      accounts={accounts as { id: string; username: string; platform: string; avatar_url: string | null }[]}
      timeZone={org.timezone}
      minLocal={localNow(org.timezone)}
      favorites={favorites}
      hashtagSets={hashtags.sets}
      frequentTags={hashtags.frequent}
      aiCaptions={aiCaptionsOn()}
      eventId={eventId}
      knownHandles={knownHandles}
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
