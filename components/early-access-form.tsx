"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { joinEarlyAccess, type EarlyAccessState } from "@/app/early-access-actions";
import { EARLY_ACCESS_PLATFORMS } from "@/lib/early-access";

/** Website form: leave an email and the platforms you use. */
export function EarlyAccessForm({ signedIn = false }: { signedIn?: boolean }) {
  const [state, action, pending] = useActionState<EarlyAccessState, FormData>(joinEarlyAccess, { status: "idle" });
  // Controlled, so nothing typed is lost if the form comes back with a message.
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  if (state.status === "done")
    return (
      <div className="site-access-card" role="status">
        <h3>You&apos;re on the list</h3>
        <p>We&apos;ll email you when your spot opens. You can use Amplo with LinkedIn in the meantime.</p>
        <Link href={signedIn ? "/onboarding/connect" : "/login"} className="button">
          {signedIn ? "Back to accounts" : "Get started free"}
        </Link>
      </div>
    );

  return (
    <form action={action} className="site-access-card">
      <label className="field">
        Email
        <input
          type="email"
          name="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="field">
        <span>
          Organization <span className="hint">(optional)</span>
        </span>
        <input
          type="text"
          name="organization"
          maxLength={120}
          autoComplete="organization"
          value={organization}
          onChange={(e) => setOrganization(e.target.value)}
        />
      </label>
      <fieldset className="site-access-platforms">
        <legend>Which platforms do you use?</legend>
        {EARLY_ACCESS_PLATFORMS.map((p) => (
          <label key={p.id}>
            <input
              type="checkbox"
              name="platforms"
              value={p.id}
              checked={picked.includes(p.id)}
              onChange={(e) =>
                setPicked((now) => (e.target.checked ? [...now, p.id] : now.filter((id) => id !== p.id)))
              }
            />
            <span>{p.name}</span>
          </label>
        ))}
      </fieldset>
      <div className="site-access-trap" aria-hidden="true">
        <label>
          Leave this empty
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.status === "error" && (
        <p className="notice error" role="alert">
          {state.message}
        </p>
      )}
      <button className="button block" disabled={pending}>
        {pending ? "Saving…" : "Request early access"}
      </button>
      <p className="small muted">
        We only use this to contact you about Amplo. See our <Link href="/privacy">privacy policy</Link>.
      </p>
    </form>
  );
}
