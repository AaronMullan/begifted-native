import { isAuthWeakPasswordError } from "@supabase/supabase-js";
import { StateCopy } from "./state-copy";

/** The message for a password change that Supabase Auth refused. */
export function passwordSaveError(error: unknown): string {
  return isAuthWeakPasswordError(error) && error.reasons.includes("pwned")
    ? StateCopy.passwordLeaked
    : StateCopy.saveFailed("your new password");
}
