import { getClientIpHash } from "@/lib/crypto";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export interface RateLimitResult {
  allowed: boolean;
}

/**
 * Serverless-safe rate limiter backed by Supabase's atomic check_rate_limit RPC.
 * Stores only hashed client IP buckets, never raw IP addresses.
 */
export async function checkRateLimit(
  request: Request,
  scope: "generate" | "create_app" | "entry",
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  if (!isSupabaseConfigured()) {
    // Allow AI generation testing even before Supabase env vars are added.
    return { allowed: true };
  }

  const ipHash = getClientIpHash(request);
  const bucket = `${scope}:${ipHash}`;
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc("check_rate_limit", {
    p_bucket: bucket,
    p_max: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    console.error(`[rate-limit] RPC error for ${scope}:`, error.message);
    return { allowed: true };
  }

  return { allowed: Boolean(data) };
}
