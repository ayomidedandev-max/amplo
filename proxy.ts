// Runs before each page request: keeps the Supabase sign-in session fresh.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });
  // Touching the user refreshes an expiring session and writes the new cookies.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Quick gate: signed-out visitors go to sign-in before any private page renders.
  // (Pages check again on the server; this just gives a clean redirect.)
  const path = request.nextUrl.pathname;
  const isPrivate = ["/home", "/compose", "/onboarding", "/settings"].some(
    (p) => path === p || path.startsWith(p + "/"),
  );
  if (!user && isPrivate) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|test-post.jpg|sw.js|icon-192.png|icon-512.png|manifest.webmanifest|api/webhooks|api/cron|api/media).*)",
  ],
};
