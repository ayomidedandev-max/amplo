import { ArrowLeft, KeyRound } from "lucide-react";
import { passwordLoginOn } from "@/lib/config";
import Link from "next/link";
import { PhotoPicker } from "@/components/photo-picker";
import { chosenName, jobTitle, userPhoto } from "@/lib/names";
import { requireWorkspace } from "@/lib/workspace";
import { AccountForm } from "./account-form";

export const metadata = { title: "Profile" };

export default async function EditAccount({ searchParams }: PageProps<"/account/edit">) {
  const saved = (await searchParams).saved;
  const { user } = await requireWorkspace();
  const name = chosenName(user) ?? "";
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <Link href="/home" className="back-link">
        <ArrowLeft aria-hidden="true" /> Home
      </Link>
      <header className="page-head">
        <h1>Profile</h1>
      </header>
      {saved && (
        <p className="notice success" role="status">
          {saved === "password" ? "Your password is saved." : "Your details are saved."}
        </p>
      )}
      <section className="card stack">
        <PhotoPicker initialUrl={userPhoto(user)} name={name || user.email || "?"} />
        <AccountForm name={name} role={jobTitle(user) ?? ""} email={user.email ?? ""} />
      </section>
      {passwordLoginOn() && (
        <section className="card stack-sm">
          <h2>Password</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {user.user_metadata?.has_password
              ? "You can sign in with your email and password."
              : "You sign in with Google. Add a password to also sign in with your email."}
          </p>
          <Link href="/account/password" className="button secondary" style={{ justifySelf: "start" }}>
            {user.user_metadata?.has_password ? "Change password" : "Set a password"} <KeyRound aria-hidden="true" />
          </Link>
        </section>
      )}
    </div>
  );
}
