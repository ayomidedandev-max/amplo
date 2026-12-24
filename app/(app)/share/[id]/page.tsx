import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { shareLinks, whatsappMessage } from "@/lib/whatsapp";
import { requireWorkspace } from "@/lib/workspace";
import { ShareForm } from "./share-form";

export const metadata = { title: "Share to WhatsApp" };

type Account = { platform: string; username: string };
type Variant = {
  status: string;
  permalink: string | null;
  removed_on_platform_at: string | null;
  social_account_id: string;
};
type Media = { public_url: string; position: number; kind: string | null };

export default async function SharePage({ params }: PageProps<"/share/[id]">) {
  const { id } = await params;
  const { org } = await requireWorkspace();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/home");
  const supabase = await createClient();
  const [{ data: post }, { data: accounts }, { data: saved }] = await Promise.all([
    supabase
      .from("posts")
      .select(
        "id, caption, status, post_variants(status, permalink, removed_on_platform_at, social_account_id), media(public_url, position, kind)",
      )
      .eq("id", id)
      .eq("organization_id", org.id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase.from("social_account_summaries").select("id, platform, username").eq("organization_id", org.id),
    supabase.from("organizations").select("whatsapp_ending").eq("id", org.id).maybeSingle(),
  ]);
  // Not posted yet, deleted, or in another workspace: nothing to share.
  if (!post) redirect("/home");
  const byId = new Map((accounts ?? []).map((a) => [a.id as string, a as unknown as Account]));
  const live = (post.post_variants as Variant[]).filter((v) => v.status === "published" && !v.removed_on_platform_at);
  if (!live.length) redirect("/home");

  const links = shareLinks(
    live.flatMap((v) => {
      const a = byId.get(v.social_account_id);
      return a ? [{ platform: a.platform, username: a.username, permalink: v.permalink }] : [];
    }),
  );
  const media = [...(post.media as Media[])]
    .sort((a, b) => a.position - b.position)
    .map((m) => ({ url: m.public_url, video: m.kind === "video" }));

  return (
    <div className="page share-page">
      <Link href="/home" className="button ghost small" style={{ justifySelf: "start" }}>
        <ArrowLeft aria-hidden="true" /> Home
      </Link>
      <header className="page-head">
        <div>
          <h1>Share to WhatsApp</h1>
          <p className="muted">Your caption and links are ready. Send them to a broadcast list, group or Status.</p>
        </div>
      </header>
      <ShareForm
        key={post.id}
        start={whatsappMessage((post.caption as string) ?? "", links)}
        links={links}
        media={media}
        savedEnding={(saved?.whatsapp_ending as string | null) ?? ""}
      />
    </div>
  );
}
