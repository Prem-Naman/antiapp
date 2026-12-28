import { getSupabaseAdmin } from "@/lib/supabase";
import type { AnnihilatedAppResponse, DestroyStyle } from "@/lib/types";

export interface DbAppRow {
  id: string;
  template: "bill_split" | "quick_vote" | "event_rsvp";
  title: string | null;
  config: Record<string, unknown> | null;
  status: "active" | "annihilated";
  destroy_style: DestroyStyle;
  expires_at: string;
  annihilated_at: string | null;
  creator_key_hash: string | null;
  created_at: string;
}

/**
 * Atomically deletes all entries and clears title, config (incl. UPI ID),
 * and creator_key_hash. Keeps only id, status='annihilated', destroy_style,
 * and annihilated_at so open viewers can play the matching animation.
 */
export async function annihilateApp(appId: string): Promise<AnnihilatedAppResponse | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc("annihilate_app", {
    p_app_id: appId,
  });

  if (error) {
    throw new Error(`Failed to annihilate app: ${error.message}`);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  return {
    status: "annihilated",
    id: row.id,
    destroyStyle: (row.destroy_style as DestroyStyle) || "explosion",
    annihilatedAt: row.annihilated_at || new Date().toISOString(),
    serverTime: new Date().toISOString(),
  };
}

/**
 * Fetches an app row and lazily annihilates it if its expiry timestamp has passed,
 * guaranteeing expired apps never open even if the scheduled cleanup job is late.
 */
export async function fetchAppWithExpiryCheck(
  appId: string
): Promise<
  | { state: "not_found" }
  | { state: "annihilated"; payload: AnnihilatedAppResponse }
  | { state: "active"; row: DbAppRow }
> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("apps")
    .select(
      "id, template, title, config, status, destroy_style, expires_at, annihilated_at, creator_key_hash, created_at"
    )
    .eq("id", appId)
    .maybeSingle();

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  if (!data) {
    return { state: "not_found" };
  }

  const row = data as DbAppRow;

  if (row.status === "annihilated") {
    return {
      state: "annihilated",
      payload: {
        status: "annihilated",
        id: row.id,
        destroyStyle: row.destroy_style || "explosion",
        annihilatedAt: row.annihilated_at || new Date().toISOString(),
        serverTime: new Date().toISOString(),
      },
    };
  }

  const isExpired = new Date(row.expires_at).getTime() <= Date.now();
  if (isExpired) {
    const annihilated = await annihilateApp(row.id);
    if (annihilated) {
      return { state: "annihilated", payload: annihilated };
    }
  }

  return { state: "active", row };
}
