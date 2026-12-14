// Publishing can take up to a minute while Instagram processes the image.
export const maxDuration = 60;

import { Suspense } from "react";
import { missingEnv } from "@/lib/config";
import { getSession } from "@/lib/session";
import { PublishForm } from "./publish-form";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main>
      <h1>Stack</h1>
      <p className="sub">Proof of concept: connect Instagram and publish a post from our own app.</p>
      <Suspense fallback={<p className="sub">Loading…</p>}>
        <HomeContent searchParams={searchParams} />
      </Suspense>
      <footer>
        <a href="/privacy">Privacy policy</a> · <a href="/data-deletion">Data deletion</a>
      </footer>
    </main>
  );
}

async function HomeContent({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const justConnected = params.connected === "1";

  const missing = missingEnv();
  const session = missing.length === 0 ? await getSession() : null;

  return (
    <>
      {error && <p className="notice error">{error}</p>}
      {justConnected && <p className="notice success">Instagram connected.</p>}

      {missing.length > 0 ? (
        <section className="card">
          <h2>Setup needed</h2>
          <p>Add these environment variables in Vercel, then redeploy:</p>
          <ul className="checklist">
            {missing.map((m) => (
              <li key={m}>
                <code>{m}</code>
              </li>
            ))}
          </ul>
        </section>
      ) : !session ? (
        <section className="card">
          <h2>1. Connect Instagram</h2>
          <p>Log in with Instagram or Facebook and allow Stack to publish to your professional account.</p>
          <a className="button" href="/api/auth/meta/login">
            Connect Instagram
          </a>
        </section>
      ) : (
        <>
          <section className="card">
            <div className="row">
              <div>
                <h2>Connected</h2>
                <p style={{ margin: 0 }}>{session.accounts.map((a) => "@" + a.username).join(", ") || "No accounts"}</p>
              </div>
              <form action="/api/auth/logout" method="post">
                <button className="secondary" type="submit">
                  Disconnect
                </button>
              </form>
            </div>
          </section>
          {session.accounts.length > 0 && (
            <section className="card">
              <h2>2. Publish a test post</h2>
              <PublishForm accounts={session.accounts} />
            </section>
          )}
        </>
      )}
    </>
  );
}
