import { config } from "@/lib/config";

/** Turns a Supabase public file link into the same file served from the app's own (verified) address. */
export function viaStack(publicUrl: string) {
  const marker = "/storage/v1/object/public/media/";
  const i = publicUrl.indexOf(marker);
  return i === -1 ? publicUrl : `${config.appUrl}/api/media/${publicUrl.slice(i + marker.length).split("?")[0]}`;
}
