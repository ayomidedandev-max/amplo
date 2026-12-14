import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Connect Instagram · Stack" };

export default async function Connect({ searchParams }: PageProps<"/onboarding/connect">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  return (
    <main>
      <p className="step">Step 2 of 2</p>
      <h1>Connect your Instagram</h1>
      <p className="sub">Stack posts for you. We never see your password, and you can disconnect at any time.</p>
      {error && <p className="notice error">{error}</p>}
        <Body />
    </main>
  );
}

async function Body() {
  await requireWorkspace();
  return (
    <section className="card stack-form">
      <div>
        <h2>Quick check before you connect</h2>
        <ul className="checklist">
          <li>
            Your Instagram is a <b>Business or Creator</b> account (Instagram app → Settings → Account type and tools).
          </li>
          <li>You know the association account&apos;s login. Instagram opens to log you in.</li>
        </ul>
      </div>
      <a className="button" href="/api/auth/meta/login">
        Connect Instagram
      </a>
      <a href="/home" className="muted-link">
        I&apos;ll do this later
      </a>
    </section>
  );
}
