// @ts-ignore - Deno-style ESM import
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

export type VerifiedUser = { id: string; email?: string };

type RequireUserResult =
  | { user: VerifiedUser; errorResponse: null }
  | { user: null; errorResponse: Response };

/**
 * Verify the caller's JWT and return the authenticated user, or a ready-made
 * 401 Response. The anon key that ships in the app bundle is NOT a user: a
 * bare `Bearer <anon key>` header fails `auth.getUser()` here, so every
 * function behind this helper is unreachable to anonymous internet callers.
 *
 * Callers must still authorize any target ID from the request body against
 * `user.id` — authentication alone does not stop one user acting on another
 * user's rows.
 */
export async function requireUser(
  req: Request,
  corsHeaders: Record<string, string>
): Promise<RequireUserResult> {
  const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader) {
    return {
      user: null,
      errorResponse: new Response(
        JSON.stringify({ error: "Missing Authorization header" }),
        { headers: jsonHeaders, status: 401 }
      ),
    };
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();
  if (error || !user) {
    return {
      user: null,
      errorResponse: new Response(
        JSON.stringify({ error: "Not authenticated" }),
        { headers: jsonHeaders, status: 401 }
      ),
    };
  }

  return { user, errorResponse: null };
}

// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

/**
 * Whether the verified user is an admin. Reads with the service role so the
 * answer doesn't depend on the caller's RLS view of `profiles`; a missing row
 * or a failed read counts as not-admin.
 */
export async function isAdmin(userId: string): Promise<boolean> {
  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle();
  return !error && data?.is_admin === true;
}

export const PLAYGROUND_RECIPIENT_REFUSAL =
  "The Playground runs only on team and test accounts' recipients.";

export type PlaygroundRecipient = {
  name: string;
  relationship_type: string | null;
  birthday: string | null;
  interests: unknown;
  known_roles: unknown;
  household_context: string | null;
  synthesized_profile: string | null;
};

/**
 * Loads a recipient for a Playground run, or null unless it belongs to a team
 * (is_admin) or test account. The Playground can send a recipient to any
 * provider, and users' AI consent covers OpenAI only. Callers must build the
 * AI input from the returned row, not from client-sent fields, or an allowed
 * id could carry anyone's profile. A missing row or failed read returns null.
 */
export async function loadPlaygroundRecipient(
  recipientId: unknown
): Promise<PlaygroundRecipient | null> {
  if (typeof recipientId !== "string" || !recipientId) return null;
  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin
    .from("recipients")
    .select(
      "name, relationship_type, birthday, interests, known_roles, household_context, synthesized_profile, profiles!inner(is_admin, is_test_account)"
    )
    .eq("id", recipientId)
    .maybeSingle();
  if (error || !data) return null;
  const { profiles, ...recipient } = data as unknown as PlaygroundRecipient & {
    profiles: { is_admin: boolean | null; is_test_account: boolean | null };
  };
  const allowed =
    profiles?.is_admin === true || profiles?.is_test_account === true;
  return allowed ? recipient : null;
}

export function forbiddenResponse(
  corsHeaders: Record<string, string>,
  message = "Forbidden"
): Response {
  return new Response(JSON.stringify({ error: message }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 403,
  });
}
