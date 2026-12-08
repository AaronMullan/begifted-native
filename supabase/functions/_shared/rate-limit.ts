// @ts-ignore - Deno-style ESM import
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAdmin } from "./require-user.ts";

// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export type RateLimitedFunction =
  | "recipient-conversation"
  | "synthesize-recipient-profile"
  | "synthesize-giver-profile"
  | "extract-user-preferences";

// Set well above observed peaks: the busiest real hour on record added 8
// people and 21 occasions, roughly 100–150 conversation turns, and the app
// re-sends a conversation turn up to three times on a 5xx, so a provider
// outage at that pace still has to fit under the hourly cap. These caps
// only exist to stop one account looping a function and spending tokens
// without bound; the provider dashboards' monthly spend limits are the
// backstop behind them.
export const RATE_LIMITS: Record<
  RateLimitedFunction,
  { perHour: number; perDay: number }
> = {
  "recipient-conversation": { perHour: 500, perDay: 2000 },
  "synthesize-recipient-profile": { perHour: 60, perDay: 300 },
  "synthesize-giver-profile": { perHour: 60, perDay: 300 },
  "extract-user-preferences": { perHour: 60, perDay: 300 },
};

/**
 * Counts this call against the user's limits for `functionName` and returns a
 * ready-made 429 when over, or null to proceed. Call it after `requireUser`
 * and before any model work.
 *
 * Admins are exempt so Playground batch runs aren't throttled; the admin read
 * happens only once a caller is over, so normal calls pay one RPC. Fails open:
 * a failed counter write must not break the add-recipient chat for everyone.
 */
export async function enforceRateLimit(
  userId: string,
  functionName: RateLimitedFunction,
  corsHeaders: Record<string, string>
): Promise<Response | null> {
  const limits = RATE_LIMITS[functionName];
  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });
  const { data: allowed, error } = await admin.rpc(
    "record_edge_function_call",
    {
      p_user_id: userId,
      p_function_name: functionName,
      p_hour_limit: limits.perHour,
      p_day_limit: limits.perDay,
    }
  );
  if (error) {
    console.error(
      `[rate-limit] ${functionName} counter failed for user ${userId}:`,
      error
    );
    return null;
  }
  if (allowed !== false) return null;
  if (await isAdmin(userId)) return null;

  console.warn(`[rate-limit] ${functionName} limit reached for user ${userId}`);
  return new Response(
    JSON.stringify({
      error: "Too many requests. Please try again later.",
    }),
    {
      status: 429,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }
  );
}
