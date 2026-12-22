/** Instagram only works for invited testers until Meta approves Amplo. Set to false once it does. */
export const INSTAGRAM_EARLY_ACCESS = true;

/** Platforms people can ask for on the website's early access form. */
export const EARLY_ACCESS_PLATFORMS = [
  { id: "instagram", name: "Instagram" },
  { id: "facebook", name: "Facebook" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "tiktok", name: "TikTok" },
  { id: "x", name: "X" },
  { id: "youtube", name: "YouTube" },
  { id: "threads", name: "Threads" },
] as const;
