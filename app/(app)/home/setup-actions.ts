"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";

/** "Hide for now": shrinks the setup card to a slim progress bar in this browser for two weeks. */
export async function hideSetupCard() {
  const { org } = await requireWorkspace();
  (await cookies()).set(`setup_hidden_${org.id}`, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
    sameSite: "lax",
    httpOnly: true,
  });
  revalidatePath("/home");
}
