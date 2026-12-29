import { isAuthWeakPasswordError } from "@supabase/supabase-js";
import { StateCopy } from "./state-copy";

/** Supabase Auth refused the password because it appears in a known breach. */
export function isLeakedPasswordError(error: unknown): boolean {
  return isAuthWeakPasswordError(error) && error.reasons.includes("pwned");
}

/** The message for a password change that Supabase Auth refused. */
export function passwordSaveError(error: unknown): string {
  return isLeakedPasswordError(error)
    ? StateCopy.passwordLeaked
    : StateCopy.saveFailed("your new password");
}
