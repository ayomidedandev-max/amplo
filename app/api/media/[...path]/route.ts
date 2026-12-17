// Serves post media from the app's own address. TikTok only downloads from websites the app owner has verified,
// and the app's files are stored on Supabase's domain, so they're passed through here.
// Only files that are already public (post photos and videos) are served.
import { config } from "@/lib/config";

export const maxDuration = 60;

const SAFE = /^(videos\/)?[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|mp4|mov)$/i;

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  if (!SAFE.test(path)) return new Response("Not found", { status: 404 });
  const upstream = await fetch(`${config.supabaseUrl}/storage/v1/object/public/media/${path}`, {
    headers: request.headers.get("range") ? { range: request.headers.get("range")! } : {},
  });
  if (!upstream.ok && upstream.status !== 206) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set("cache-control", "public, max-age=3600");
  return new Response(upstream.body, { status: upstream.status, headers });
}
