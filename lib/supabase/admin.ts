// Supabase client with full access. SERVER ONLY: never import this into client code.
// Used for things RLS deliberately blocks for browsers, like reading encrypted tokens.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

export function createAdminClient() {
  return createClient(config.supabaseUrl, config.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
