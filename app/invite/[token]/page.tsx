import { AuthDecor } from "@/components/shapes";
import { Logo } from "@/components/logo";
import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { redirect } from "next/navigation";
import { displayName } from "@/lib/names";
import { seatBlocked } from "@/lib/limits";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser, listWorkspaces, setActiveWorkspace } from "@/lib/workspace";

export const metadata = { title: "Join a workspace" };

async function loadInvite(token: string) {
  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("invitations")
    .select("id, email, role, expires_at, accepted_at, invited_by, organization_id, organizations(name)")
    .eq("token", token)
    .maybeSingle();
  if (!invite) return null;
  const org = (Array.isArray(invite.organizations) ? invite.organizations[0] : invite.organizations) as {
    name: string;
  } | null;
  let inviter: string | null = null;
  if (invite.invited_by) {
    const { data } = await admin.auth.admin.getUserById(invite.invited_by as string);
    inviter = data.user?.email ?? null;
  }
  return { ...invite, workspace: org?.name ?? "a workspace", inviter };
}

async function acceptInvite(formData: FormData) {
  "use server";
  const token = String(formData.get("token") || "");
  const user = await getUser();
  if (!user) redirect(`/login?next=/invite/${token}`);
  const invite = await loadInvite(token);
  if (!invite || invite.accepted_at || new Date(invite.expires_at as string) < new Date()) redirect(`/invite/${token}`);
  if (invite.email.toLowerCase() !== (user.email ?? "").toLowerCase()) redirect(`/invite/${token}`);
  if (await seatBlocked(invite.organization_id as string, user.id)) redirect(`/invite/${token}?full=1`);
  const admin = createAdminClient();
  await admin
    .from("memberships")
    .upsert(
      { organization_id: invite.organization_id, user_id: user.id, role: invite.role },
      { onConflict: "organization_id,user_id", ignoreDuplicates: true },
    );
  await admin
    .from("invitations")
    .update({ accepted_at: new Date().toISOString(), accepted_by: user.id })
    .eq("id", invite.id);
  await notify(
    invite.organization_id as string,
    {
      type: "invite_accepted",
      title: `${displayName(user)} just joined ${invite.workspace}`,
      body: `They're in as ${invite.role === "admin" ? "an admin" : "an editor"}.`,
      link: "/settings",
    },
    { except: [user.id] },
  );
  await setActiveWorkspace(invite.organization_id as string);
  redirect("/home");
}

export default async function InvitePage({ params, searchParams }: PageProps<"/invite/[token]">) {
  const full = (await searchParams).full === "1";
  const { token } = await params;
  const invite = await loadInvite(token);
  const user = await getUser();

  const shell = (children: React.ReactNode) => (
    <main className="auth">
      <AuthDecor />
      <div className="auth-card">
        <span className="brand-name">
          <Logo height={30} />
        </span>
        {children}
      </div>
    </main>
  );

  if (!invite) {
    return shell(
      <section className="card stack-sm">
        <h1>Invite not found</h1>
        <p className="muted">This link is wrong or was cancelled. Ask whoever invited you for a new one.</p>
      </section>,
    );
  }
  if (invite.accepted_at) {
    return shell(
      <section className="card stack-sm">
        <h1>Already accepted</h1>
        <p className="muted">This invite has been used.</p>
        <Link className="button" href="/home" style={{ justifySelf: "start" }}>
          Go to {APP_NAME}
        </Link>
      </section>,
    );
  }
  if (new Date(invite.expires_at as string) < new Date()) {
    return shell(
      <section className="card stack-sm">
        <h1>Invite expired</h1>
        <p className="muted">Invites work for 7 days. Ask whoever invited you to send a new one.</p>
      </section>,
    );
  }

  const roleText = invite.role === "admin" ? "an admin" : "an editor";
  const intro = (
    <div className="stack-sm">
      <h1>Join {invite.workspace}</h1>
      <p className="muted">
        {invite.inviter ? <b>{invite.inviter}</b> : "Someone"} invited <b>{invite.email}</b> to join as {roleText}.
      </p>
      {full && (
        <p className="notice error" role="alert">
          This workspace&apos;s team is full. Ask whoever invited you to make room, then open this link again.
        </p>
      )}
    </div>
  );

  if (!user) {
    return shell(
      <>
        {intro}
        <Link
          className="button block"
          href={`/login?next=${encodeURIComponent(`/invite/${token}`)}&email=${encodeURIComponent(invite.email)}`}
        >
          Sign in to accept
        </Link>
        <p className="small muted" style={{ textAlign: "center" }}>
          New to {APP_NAME}? Signing in creates your account.
        </p>
      </>,
    );
  }

  if ((user.email ?? "").toLowerCase() !== invite.email.toLowerCase()) {
    return shell(
      <>
        {intro}
        <p className="notice error">
          You&apos;re signed in as {user.email}, but this invite is for {invite.email}. Sign out, then open this link
          again and sign in with {invite.email}.
        </p>
        <form action="/auth/signout" method="post">
          <button type="submit" className="secondary block">
            Sign out
          </button>
        </form>
      </>,
    );
  }

  const already = (await listWorkspaces(user.id)).some((w) => w.id === invite.organization_id);
  return shell(
    <>
      {intro}
      {already ? (
        <Link className="button block" href="/home">
          You&apos;re already in this workspace. Open it
        </Link>
      ) : (
        <form action={acceptInvite}>
          <input type="hidden" name="token" value={token} />
          <button type="submit" className="block">
            Accept and join
          </button>
        </form>
      )}
    </>,
  );
}
