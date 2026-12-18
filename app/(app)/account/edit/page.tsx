import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PhotoPicker } from "@/components/photo-picker";
import { chosenName, jobTitle, userPhoto } from "@/lib/names";
import { requireWorkspace } from "@/lib/workspace";
import { AccountForm } from "./account-form";

export const metadata = { title: "Edit account details" };

export default async function EditAccount() {
  const { user } = await requireWorkspace();
  const name = chosenName(user) ?? "";
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <Link href="/account" className="back-link">
        <ArrowLeft aria-hidden="true" /> Account &amp; workspaces
      </Link>
      <header className="page-head">
        <h1>Edit account details</h1>
      </header>
      <section className="card stack">
        <PhotoPicker initialUrl={userPhoto(user)} name={name || user.email || "?"} />
        <AccountForm name={name} role={jobTitle(user) ?? ""} email={user.email ?? ""} />
      </section>
    </div>
  );
}
