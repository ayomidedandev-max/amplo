// How a person is shown in the app: the name they chose, else their Google name, else their email.
type MaybeUser = { email?: string | null; user_metadata?: Record<string, unknown> | null } | null | undefined;

export function chosenName(user: MaybeUser): string | null {
  const m = (user?.user_metadata ?? {}) as { display_name?: string; full_name?: string; name?: string };
  const n = (m.display_name || m.full_name || m.name || "").trim();
  return n || null;
}

export function displayName(user: MaybeUser): string {
  return chosenName(user) ?? user?.email ?? "Someone";
}

/** First name for greetings ("Good morning, Ayomide"). */
export function firstName(user: MaybeUser): string {
  const n = chosenName(user);
  if (n) return n.split(/\s+/)[0];
  const local = (user?.email ?? "").split("@")[0].split(/[._-]/)[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : "there";
}

/** The role they gave in onboarding ("Social media manager"), if any. */
export function jobTitle(user: MaybeUser): string | null {
  const t = ((user?.user_metadata ?? {}) as { job_title?: string }).job_title;
  return t?.trim() || null;
}

/**
 * Their profile photo: one they uploaded, else their Google photo.
 * If they removed their photo on purpose, we don't fall back to Google's.
 */
export function userPhoto(user: MaybeUser): string | null {
  const m = (user?.user_metadata ?? {}) as {
    photo_url?: string | null;
    photo_removed?: boolean;
    avatar_url?: string;
    picture?: string;
  };
  if (m.photo_url) return m.photo_url;
  if (m.photo_removed) return null;
  return m.avatar_url || m.picture || null;
}
