/** "What does your organization specialize in?" — the choices, in the order shown. */
export const ORG_KINDS: { value: string; label: string }[] = [
  { value: "education", label: "Academic / Educational" },
  { value: "student_group", label: "Student group or club" },
  { value: "business", label: "Business & retail" },
  { value: "finance", label: "Finance & banking" },
  { value: "technology", label: "Technology" },
  { value: "health", label: "Health & wellness" },
  { value: "media", label: "Media, arts & entertainment" },
  { value: "hospitality", label: "Hospitality, food & events" },
  { value: "non_profit", label: "Non-profit / NGO" },
  { value: "faith_group", label: "Religious / faith-based" },
  { value: "government", label: "Government & public sector" },
  { value: "other", label: "Other" },
];

export const ORG_KIND_VALUES = ORG_KINDS.map((k) => k.value);

/** How a workspace's category reads on screen ("Other" shows what they typed). */
export function orgKindLabel(kind: string, other?: string | null) {
  if (kind === "other") return other?.trim() || "Organization";
  return ORG_KINDS.find((k) => k.value === kind)?.label ?? "Organization";
}
