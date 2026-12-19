import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { LibraryGrid, type LibraryItem } from "./library-grid";

export const metadata = { title: "Library" };

type Row = {
  id: string;
  storage_path: string;
  public_url: string;
  kind: string | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  created_at: string;
  post_id: string | null;
  hidden_from_library: boolean | null;
  posts: { deleted_at: string | null } | null;
};

export default async function Library({ searchParams }: PageProps<"/library">) {
  const params = await searchParams;
  const { org } = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("media")
    .select(
      "id, storage_path, public_url, kind, width, height, duration_seconds, created_at, post_id, hidden_from_library, posts(deleted_at)",
    )
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(600);

  // One tile per file, however many posts use it. Posts in Recently deleted don't count.
  const byFile = new Map<string, LibraryItem>();
  const hidden = new Set(
    ((data ?? []) as unknown as Row[]).filter((r) => r.hidden_from_library).map((r) => r.storage_path),
  );
  for (const r of (data ?? []) as unknown as Row[]) {
    if (hidden.has(r.storage_path)) continue;
    const deleted = !!r.post_id && !!r.posts?.deleted_at;
    let item = byFile.get(r.storage_path);
    if (!item) {
      if (deleted) continue;
      item = {
        id: r.id,
        path: r.storage_path,
        url: r.public_url,
        kind: r.kind === "video" ? "video" : "image",
        ratio: r.width && r.height ? r.width / r.height : 1,
        duration: r.duration_seconds,
        addedAt: r.created_at,
        uses: 0,
      };
      byFile.set(r.storage_path, item);
    }
    if (r.post_id && !deleted) item.uses++;
  }
  const items = [...byFile.values()];
  const filter = params.show === "photos" || params.show === "videos" ? params.show : "all";

  return (
    <div className="page library-page">
      <header className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <h1>Library</h1>
          <p className="muted">Every photo and video in {org.name}, ready to use again.</p>
        </div>
      </header>
      <LibraryGrid
        // Start fresh (selection cleared, message shown) whenever the set of items changes.
        key={`${items.map((i) => i.id).join(",")}|${params.deleted ?? ""}|${params.failed ?? ""}`}
        items={items}
        filter={filter}
        deleted={typeof params.deleted === "string" ? Number(params.deleted) || 0 : 0}
        failed={params.failed === "1"}
      />
    </div>
  );
}
