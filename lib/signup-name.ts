import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sentry from "@sentry/react-native";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { nameColumns, splitFullName } from "./name-parts";
import type { NameParts } from "./name-parts";

const PENDING_KEY = "begifted-pending-signup-name";

// `name` is the single-string shape stored by app versions from before the
// split; a marker in that shape can still be waiting on a device.
type PendingSignUpName =
  | { email: string; first: string; last: string }
  | { email: string; name: string };

function pendingParts(pending: PendingSignUpName): NameParts {
  return "name" in pending
    ? splitFullName(pending.name)
    : { first: pending.first, last: pending.last };
}

/**
 * The name typed at signup reaches `profiles` through auth metadata:
 * `signUp({ options: { data: { first_name, last_name } } })` stores it on the
 * auth user and the `on_auth_user_created` trigger copies it into the profile
 * row it inserts.
 * That is the only path that works while email confirmation is pending — there
 * is no session then, so a client write is RLS-filtered to zero rows and still
 * reports success.
 *
 * This is the belt-and-braces half: with a session in hand, read the row back
 * (an unchanged write is indistinguishable from a successful one) and upsert if
 * the name is missing. Upsert, not update, so a missing profile row is created
 * rather than silently skipped. Failures go to Sentry instead of blocking the
 * user, whose account already exists by this point.
 */
export async function confirmSignUpNameSaved(
  userId: string,
  name: NameParts
): Promise<void> {
  try {
    const columns = nameColumns(name);
    const { data, error } = await supabase
      .from("profiles")
      .select("first_name, last_name")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    if (
      data &&
      (data.first_name ?? null) === columns.first_name &&
      (data.last_name ?? null) === columns.last_name
    ) {
      return;
    }

    // .select().single() turns an RLS-filtered no-op into an error, which a
    // bare write would not surface.
    const { error: repairError } = await supabase
      .from("profiles")
      .upsert({ id: userId, ...columns }, { onConflict: "id" })
      .select("first_name")
      .single();
    if (repairError) throw repairError;
  } catch (err) {
    Sentry.captureException(
      err instanceof Error ? err : new Error(String(err)),
      { tags: { feature: "signup-name" } }
    );
  }
}

/**
 * A repeat `signUp()` by a user who never confirmed their email reuses the
 * existing auth user, and GoTrue discards `options.data` on that path — so the
 * name never reaches the server and no trigger can copy it. Carry it on the
 * device instead, and write it once a session exists.
 */
export async function markPendingSignUpName(
  email: string,
  name: NameParts
): Promise<void> {
  try {
    const pending: PendingSignUpName = {
      email: email.toLowerCase(),
      first: name.first,
      last: name.last,
    };
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Best-effort: worst case the user sets their name in Settings.
  }
}

/**
 * Writes `name` only when the profile has neither name part, so a name the
 * account already has in parts is never replaced. A `full_name` without parts can be
 * replaced: the signup trigger leaves Google's combined token name that way so
 * the provider's own given/family names land here. Resolves true when it
 * wrote. Throws on failure; callers decide whether that is reportable or
 * retryable.
 */
export async function fillProfileNameIfMissing(
  userId: string,
  name: NameParts
): Promise<boolean> {
  const columns = nameColumns(name);
  if (!columns.full_name) return false;

  const { data, error } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (data?.first_name || data?.last_name) return false;

  // .select().single() turns an RLS-filtered no-op into an error, which a bare
  // write would not surface.
  const { error: writeError } = await supabase
    .from("profiles")
    .upsert({ id: userId, ...columns }, { onConflict: "id" })
    .select("first_name")
    .single();
  if (writeError) throw writeError;
  return true;
}

/**
 * Fills the profile's name only when it has none, so a repeat signup
 * never overwrites a name the account already has. Only the account the name
 * was typed for gets it; a marker for another email is left for that account.
 * Resolves true when it wrote a name, so the caller can drop the cached
 * profile — a stale NULL there would be saved back over the name by the
 * profile screen's next edit.
 */
export async function flushPendingSignUpName(user: User): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    if (!raw) return false;
    const pending = JSON.parse(raw) as PendingSignUpName;
    if (pending.email !== user.email?.toLowerCase()) return false;

    const wrote = await fillProfileNameIfMissing(
      user.id,
      pendingParts(pending)
    );
    await AsyncStorage.removeItem(PENDING_KEY);
    return wrote;
  } catch (err) {
    // Marker stays; retried on the next authenticated load.
    Sentry.captureException(
      err instanceof Error ? err : new Error(String(err)),
      { tags: { feature: "signup-name" } }
    );
    return false;
  }
}
