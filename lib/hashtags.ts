// Saved hashtag sets and the hashtags a workspace uses most.
import "server-only";
import { createClient } from "@/lib/supabase/server";

export type HashtagSet = { id: string; name: string; tags: string[] };

export async function getHashtagData(organizationId: string) {
  const supabase = await createClient();
  const [{ data: sets }, { data: recent }] = await Promise.all([
    supabase.from("hashtag_sets").select("id, name, tags").eq("organization_id", organizationId).order("created_at"),
    supabase
      .from("posts")
      .select("caption")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  // Count hashtags across the last 100 posts; anything used twice or more is "frequent".
  const counts = new Map<string, { tag: string; n: number }>();
  for (const row of recent ?? []) {
    for (const tag of (row.caption as string).match(/#[\p{L}\p{N}_]+/gu) ?? []) {
      const key = tag.toLowerCase();
      const entry = counts.get(key) ?? { tag, n: 0 };
      entry.n += 1;
      counts.set(key, entry);
    }
  }
  const frequent = [...counts.values()]
    .filter((e) => e.n >= 2)
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map((e) => e.tag);
  return { sets: (sets ?? []) as HashtagSet[], frequent };
}
