// @ts-ignore - Deno HTTP imports are resolved at runtime
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
// @ts-ignore - Deno-style ESM import
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// @ts-ignore - Deno-style ESM import
import { decodeJwt, importPKCS8, SignJWT } from "https://esm.sh/jose@5.9.6";
import { internalErrorResponse } from "../_shared/error-response.ts";
import { deleteStripeCustomers, type StripeCustomerRef } from "./stripe.ts";
import { deleteCustomerIoPerson } from "./customerio.ts";

// Permanently deletes the caller's account and all data they own (DEV-260).
// We verify the caller's JWT, then delete with the service role using the
// user_id from the verified token -- never from the body -- so a caller can
// only ever delete themselves.
//
// There is no single cascade to lean on: profiles is not FK-linked to
// auth.users, and recipients/contact_requests are ON DELETE NO ACTION (they
// would block a profile delete). So we delete owned rows in FK-safe order,
// then the auth user last. Deleting recipients cascades all recipient-scoped
// data (gift_suggestions, gift_history, gift_feedback, outbound_clicks,
// occasions, prompt_test_runs); deleting the profile cascades user_preferences;
// deleting the auth user cascades app_notifications, user_legal_acceptances,
// and user_push_tokens. Data is removed before the auth user so a mid-way
// failure leaves the account intact and safely retryable.
//
// Apple requires revoking Sign in with Apple tokens on account deletion.
// Supabase keeps no Apple refresh token for ID-token sign-ins, so the client
// re-authorizes with Apple and sends the fresh authorization code; we exchange
// it for a refresh token and revoke that. Revocation runs before any data is
// deleted, so a failure leaves the account intact rather than deleted with a
// live Apple grant. When the right grant can't be reached — off iOS, where no
// code can be obtained, or a device signed into a different Apple ID — deletion
// must still be possible, so it proceeds unrevoked and is logged.
//
// Stripe customers are deleted before any data too, and a Stripe failure
// refuses the delete: an account removed while its subscription keeps billing
// is the worse outcome, and the user can retry. The webhook log rows that
// carry the user's email and Stripe ids are deleted with the rest of their
// data.
//
// gift_generation_runs is telemetry with no foreign keys, so nothing cascades
// to it. Its rows are kept for the funnel counts and stripped of everything
// about the person by anonymize_gift_generation_runs, once the owned rows are
// deleted. A run still generating at that moment is covered by an insert
// trigger on the table.
//
// The Customer.io person goes last, after the auth user: customerio-sync
// skips any event whose auth user is gone, so no sync that starts afterwards
// can re-create the person (customerio.ts narrows the window for one already
// past that check).
// The account is already gone by then, so a Customer.io failure is logged,
// not returned.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// @ts-ignore - Deno env at runtime
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
// @ts-ignore - Deno env at runtime
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
// @ts-ignore - Deno env at runtime
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// @ts-ignore - Deno env at runtime
const appleTeamId = Deno.env.get("APPLE_TEAM_ID") ?? "";
// @ts-ignore - Deno env at runtime
const appleKeyId = Deno.env.get("APPLE_KEY_ID") ?? "";
// @ts-ignore - Deno env at runtime
const applePrivateKey = Deno.env.get("APPLE_PRIVATE_KEY") ?? "";
// The native app's tokens are issued to its bundle ID, so the bundle ID is the
// client_id Apple expects on token exchange and revocation.
// @ts-ignore - Deno env at runtime
const appleClientId = Deno.env.get("APPLE_CLIENT_ID") ?? "com.begifted.app";
// Same names as the be-gifted webhook, which picks the key by event livemode.
const stripeKeys = {
  // @ts-ignore - Deno env at runtime
  live: Deno.env.get("STRIPE_SECRET_KEY") || undefined,
  // @ts-ignore - Deno env at runtime
  test: Deno.env.get("STRIPE_SECRET_KEY_TEST") || undefined,
};
const customerIo = {
  // @ts-ignore - Deno env at runtime
  siteId: Deno.env.get("CUSTOMERIO_SITE_ID") ?? "",
  // @ts-ignore - Deno env at runtime
  trackApiKey: Deno.env.get("CUSTOMERIO_TRACK_API_KEY") ?? "",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader) {
      return jsonResponse({ error: "Missing Authorization header" }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: "Not authenticated" }, 401);
    }

    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });
    const userId = user.id;

    // A preservation hold keeps the account and everything in it. The user
    // sees the ordinary delete failure, not a reason.
    const { data: restriction, error: restrictionError } = await admin
      .from("account_restrictions")
      .select("hold_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (restrictionError) {
      return jsonResponse({ error: "Failed to delete account" }, 500);
    }
    if (restriction?.hold_at) {
      console.warn(
        `[delete-account] refused: preservation hold user=${userId}`
      );
      return jsonResponse({ error: "Failed to delete account" }, 500);
    }

    // Before the Apple revoke: a Stripe refusal must leave the grant live.
    const stripeError = await deleteStripeData(admin, userId, user.email);
    if (stripeError) {
      console.error(`[delete-account] Stripe: ${stripeError} user=${userId}`);
      return jsonResponse({ error: "Failed to delete account" }, 500);
    }

    // After the hold check and Stripe: a refused delete must leave the Apple
    // grant live.
    await revokeAppleIfLinked(req, user);

    // Photos sit at public URLs, so they go before the rows that point at
    // them. Both buckets key objects by the owner's user ID.
    for (const bucket of PHOTO_BUCKETS) {
      const removeError = await removeUserFolder(admin, bucket, userId);
      if (removeError) {
        return jsonResponse(
          { error: `Failed to delete ${bucket}: ${removeError}` },
          500
        );
      }
    }

    // FK-safe order. Each delete targets only rows owned by the verified user.
    const ownedDeletes: { table: string; column: string }[] = [
      { table: "contact_requests", column: "user_id" },
      { table: "occasions", column: "user_id" },
      { table: "recipients", column: "user_id" },
      { table: "profiles", column: "id" },
    ];

    for (const { table, column } of ownedDeletes) {
      const { error } = await admin.from(table).delete().eq(column, userId);
      if (error) {
        return jsonResponse(
          { error: `Failed to delete ${table}: ${error.message}` },
          500
        );
      }
    }

    // After the profile is gone: the database function refuses while it
    // exists. A failure here leaves the auth user, so the delete is retryable.
    const { error: runsError } = await admin.rpc(
      "anonymize_gift_generation_runs",
      { p_user_id: userId }
    );
    if (runsError) {
      return jsonResponse(
        { error: `Failed to clear generation records: ${runsError.message}` },
        500
      );
    }

    const { error: authDeleteError } =
      await admin.auth.admin.deleteUser(userId);
    if (authDeleteError) {
      return jsonResponse(
        { error: `Failed to delete account: ${authDeleteError.message}` },
        500
      );
    }

    const customerIoError = await deleteCustomerIoPerson(userId, customerIo);
    if (customerIoError) {
      console.error(
        `[delete-account] Customer.io person not deleted: ${customerIoError} user=${userId}`
      );
    }

    return jsonResponse({ success: true }, 200);
  } catch (err) {
    return internalErrorResponse("delete-account", err, corsHeaders);
  }
});

const PHOTO_BUCKETS = ["avatars", "recipient-photos"];

// The webhook links an event to a user by user_id, or leaves it unmatched
// (user_id null) with only the checkout email, so both lead to the user's
// Stripe customers. A matched row with this email belongs to whichever account
// it was matched to, which may not be this one. Returns an error message, or
// null once Stripe and the log are clean.
async function deleteStripeData(
  // deno-lint-ignore no-explicit-any
  admin: any,
  userId: string,
  email: string | undefined
): Promise<string | null> {
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("stripe_customer_id, stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) return profileError.message;
  const profileCustomer: string | null = profile?.stripe_customer_id ?? null;

  const { data: linked, error: linkedError } = await admin
    .from("stripe_webhook_events")
    .select("id, stripe_customer_id, livemode")
    .eq("user_id", userId);
  if (linkedError) return linkedError.message;

  // ilike narrows on the server; PostgREST reads `*` and `_` in the pattern
  // as wildcards, so it can over-match, and the exact compare here settles it.
  let unmatched: typeof linked = [];
  if (email) {
    const { data, error } = await admin
      .from("stripe_webhook_events")
      .select("id, stripe_customer_id, livemode, email")
      .is("user_id", null)
      .ilike("email", email);
    if (error) return error.message;
    unmatched = (data ?? []).filter(
      (row: { email: string }) =>
        row.email.toLowerCase() === email.toLowerCase()
    );
  }

  const customers = new Map<string, StripeCustomerRef>();
  if (profileCustomer) {
    customers.set(profileCustomer, { id: profileCustomer, mode: null });
  }
  for (const row of [...(linked ?? []), ...unmatched]) {
    if (!row.stripe_customer_id) continue;
    customers.set(row.stripe_customer_id, {
      id: row.stripe_customer_id,
      mode: row.livemode ? "live" : "test",
    });
  }
  if (profileCustomer && !customers.get(profileCustomer)?.mode) {
    const { data, error } = await admin
      .from("stripe_webhook_events")
      .select("livemode")
      .eq("stripe_customer_id", profileCustomer)
      .limit(1);
    if (error) return error.message;
    if (data?.length) {
      customers.set(profileCustomer, {
        id: profileCustomer,
        mode: data[0].livemode ? "live" : "test",
      });
    }
  }

  // An unmatched row can name a customer that was later linked to someone
  // else (e.g. after an operator fixed a typo'd checkout email).
  const ids = [...customers.keys()];
  if (ids.length > 0) {
    const [otherProfiles, otherRows] = await Promise.all([
      admin
        .from("profiles")
        .select("stripe_customer_id")
        .in("stripe_customer_id", ids)
        .neq("id", userId),
      admin
        .from("stripe_webhook_events")
        .select("stripe_customer_id")
        .in("stripe_customer_id", ids)
        .not("user_id", "is", null)
        .neq("user_id", userId),
    ]);
    if (otherProfiles.error) return otherProfiles.error.message;
    if (otherRows.error) return otherRows.error.message;
    for (const row of [...otherProfiles.data, ...otherRows.data]) {
      customers.delete(row.stripe_customer_id);
    }
  }

  if (customers.size > 0) {
    // Unlinked first: the webhook resolves a customer to a user through the
    // profile, and the cancellation event Stripe sends must not find this
    // account while it is still being deleted. Restored if Stripe fails, or a
    // retry could find no customer and delete the account while it bills; a
    // restored id Stripe already deleted reads as gone on the retry.
    const { error } = await admin
      .from("profiles")
      .update({ stripe_customer_id: null, stripe_subscription_id: null })
      .eq("id", userId);
    if (error) return error.message;

    try {
      await deleteStripeCustomers([...customers.values()], stripeKeys);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const { error: restoreError } = await admin
        .from("profiles")
        .update({
          stripe_customer_id: profileCustomer,
          stripe_subscription_id: profile?.stripe_subscription_id ?? null,
        })
        .eq("id", userId);
      return restoreError
        ? `${message}; profile Stripe ids not restored (${profileCustomer}): ${restoreError.message}`
        : message;
    }
  }

  const rowIds = [...(linked ?? []), ...unmatched].map(
    (row: { id: string }) => row.id
  );
  return await deleteWebhookRows(admin, rowIds, [...customers.keys()]);
}

async function deleteWebhookRows(
  // deno-lint-ignore no-explicit-any
  admin: any,
  rowIds: string[],
  customerIds: string[]
): Promise<string | null> {
  for (const [column, values] of [
    ["id", rowIds],
    ["stripe_customer_id", customerIds],
  ] as const) {
    if (values.length === 0) continue;
    const { error } = await admin
      .from("stripe_webhook_events")
      .delete()
      .in(column, values);
    if (error) return error.message;
  }
  return null;
}

// Storage lists at most `limit` entries per call, so page until a short page.
// Returns an error message, or null once the folder is empty.
async function removeUserFolder(
  // deno-lint-ignore no-explicit-any
  admin: any,
  bucket: string,
  userId: string
): Promise<string | null> {
  const pageSize = 100;
  // A remove that reports success but leaves the files would otherwise list
  // the same page forever.
  for (let page = 0; page < 50; page++) {
    const { data, error } = await admin.storage
      .from(bucket)
      .list(userId, { limit: pageSize });
    if (error) return error.message;
    // Folder entries have no id and can't be removed by path; uploads are
    // flat under the user's folder, so skipping them leaves nothing behind.
    const files = (data ?? []).filter((f: { id: string | null }) => f.id);
    if (files.length === 0) return null;
    const paths = files.map((f: { name: string }) => `${userId}/${f.name}`);
    const { error: removeError } = await admin.storage
      .from(bucket)
      .remove(paths);
    if (removeError) return removeError.message;
    if (data.length < pageSize) return null;
  }
  return "too many files to remove";
}

async function revokeAppleIfLinked(
  req: Request,
  user: { id: string; identities?: { id: string; provider: string }[] }
): Promise<void> {
  const appleIdentity = (user.identities ?? []).find(
    (identity) => identity.provider === "apple"
  );
  if (!appleIdentity) return;

  const body = await req.json().catch(() => ({}));
  const code =
    typeof body?.apple_authorization_code === "string"
      ? body.apple_authorization_code
      : "";
  if (!code) {
    console.warn(
      `[delete-account] Apple identity without authorization code; deleting unrevoked (user ${user.id})`
    );
    return;
  }

  const revoked = await revokeAppleGrant(code, appleIdentity.id);
  if (!revoked) {
    console.warn(
      `[delete-account] Device Apple ID differs from the account's; deleting unrevoked (user ${user.id})`
    );
  }
}

async function appleClientSecret(): Promise<string> {
  if (!appleTeamId || !appleKeyId || !applePrivateKey) {
    throw new Error("Apple revocation secrets are not configured");
  }
  // Secrets often store the .p8 with literal "\n" sequences.
  const key = await importPKCS8(applePrivateKey.replace(/\\n/g, "\n"), "ES256");
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: appleKeyId })
    .setIssuer(appleTeamId)
    .setIssuedAt(now)
    .setExpirationTime(now + 300)
    .setAudience("https://appleid.apple.com")
    .setSubject(appleClientId)
    .sign(key);
}

// Resolves false without revoking when the code belongs to a different Apple
// ID than the account's (e.g. a shared device), which would otherwise revoke
// the wrong grant and leave the account's own grant live.
async function revokeAppleGrant(
  authorizationCode: string,
  expectedSub: string
): Promise<boolean> {
  const clientSecret = await appleClientSecret();

  const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: appleClientId,
      client_secret: clientSecret,
      code: authorizationCode,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(
      `Apple token exchange failed: ${tokenRes.status} ${await tokenRes.text()}`
    );
  }
  const tokens = await tokenRes.json();
  // Received directly from Apple over TLS, so decoding without verifying the
  // signature is sufficient to read the subject.
  if (!tokens.id_token || decodeJwt(tokens.id_token).sub !== expectedSub) {
    return false;
  }
  const token: string | undefined = tokens.refresh_token ?? tokens.access_token;
  const tokenTypeHint = tokens.refresh_token ? "refresh_token" : "access_token";
  if (!token) throw new Error("Apple token exchange returned no token");

  // Revoking the refresh token ends the user's whole grant for this app.
  const revokeRes = await fetch("https://appleid.apple.com/auth/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: appleClientId,
      client_secret: clientSecret,
      token,
      token_type_hint: tokenTypeHint,
    }),
  });
  if (!revokeRes.ok) {
    throw new Error(
      `Apple token revocation failed: ${revokeRes.status} ${await revokeRes.text()}`
    );
  }
  return true;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
