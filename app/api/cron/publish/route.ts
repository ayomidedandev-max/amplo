// Called once a minute by the timer inside the database (pg_cron).
// Picks up posts whose scheduled time has passed and publishes them.
import { NextRequest, NextResponse } from "next/server";
import { isValidCronRequest } from "@/lib/cron-secret";
import { finishProcessing, publishPost } from "@/lib/publisher";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!isValidCronRequest(request.headers.get("authorization"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const admin = createAdminClient();
  // Videos Instagram has been processing since an earlier run.
  const processing = await finishProcessing().catch((err) => {
    console.error("finishProcessing failed", err);
    return { checked: 0 };
  });
  const { data: due, error } = await admin.rpc("claim_due_posts", { max_posts: 3 });
  if (error) {
    console.error("claim_due_posts failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const summary = [];
  for (const post of (due ?? []) as { id: string }[]) {
    try {
      const results = await publishPost(post.id);
      summary.push({ post: post.id, results: results.map((r) => ({ ok: r.ok })) });
    } catch (err) {
      console.error("Scheduled publish crashed", post.id, err);
      await admin.from("posts").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", post.id);
      summary.push({ post: post.id, crashed: true });
    }
  }
  // "Post now" posts whose screen was closed half-way: finish the accounts that were never started.
  const { data: abandoned } = await admin
    .from("posts")
    .select("id, post_variants!inner(status)")
    .eq("status", "publishing")
    .eq("post_variants.status", "pending")
    .lt("updated_at", new Date(Date.now() - 3 * 60 * 1000).toISOString())
    .limit(3);
  for (const post of abandoned ?? []) {
    try {
      await publishPost(post.id);
      summary.push({ post: post.id, resumed: true });
    } catch (err) {
      console.error("Resuming publish crashed", post.id, err);
    }
  }
  return NextResponse.json({ ok: true, processed: summary.length, summary, videosChecked: processing.checked });
}
