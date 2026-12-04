import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sentry from "@sentry/react-native";
import type { User } from "@supabase/supabase-js";
import * as Clipboard from "expo-clipboard";
import {
  acceptInvite,
  acceptInviteByEmail,
  inviteCodeFromLink,
} from "./api/invites";

const PENDING_KEY = "begifted-pending-invite-code";

/**
 * An invite link usually opens the app before the friend has an account, and
 * the signup that follows may be email, Google or Apple — only the last two
 * give a session straight away, and none of them can carry the code through
 * auth metadata reliably. So the code waits on the device and is redeemed
 * once any session exists.
 */
export async function setPendingInviteCode(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, code);
  } catch {
    // Best-effort: the signup still works, the invite just isn't credited.
  }
}

const CLIPBOARD_CHECKED_KEY = "begifted-invite-clipboard-checked";

/**
 * A friend who installs from TestFlight arrives without the invite link, so
 * the invite web page leaves it on the clipboard as a URL on the way out.
 * Read once, on the first launch or by a new account's first credit attempt:
 * getUrlAsync shows iOS's paste prompt, which must never reach an established
 * user. hasUrlAsync doesn't prompt, so
 * a clipboard without a URL costs nothing. Tapping Don't Allow Paste leaves
 * the email claim from the invite page as the fallback.
 */
export async function adoptClipboardInvite(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(CLIPBOARD_CHECKED_KEY)) return;
    // Marked before reading, so a crash or kill mid-prompt can't re-prompt.
    await AsyncStorage.setItem(CLIPBOARD_CHECKED_KEY, "true");
    // A link that opened the app already left its code; it wins.
    if (await AsyncStorage.getItem(PENDING_KEY)) return;
    if (!(await Clipboard.hasUrlAsync())) return;
    const url = await Clipboard.getUrlAsync();
    const code = url ? inviteCodeFromLink(url) : null;
    if (code) await setPendingInviteCode(code);
  } catch {
    // Best-effort, like the link path: the email claim still applies.
  }
}

type FlushResult = "credited" | "declined" | "none" | "error";

/**
 * Redeems a waiting invite code for the signed-in account. The code is
 * dropped once the server has answered, whether or not it credited the
 * invite; on a network or server error it stays for the next launch.
 */
export async function flushPendingInvite(): Promise<FlushResult> {
  try {
    const code = await AsyncStorage.getItem(PENDING_KEY);
    if (!code) return "none";
    const credited = await acceptInvite(code);
    await AsyncStorage.removeItem(PENDING_KEY);
    return credited ? "credited" : "declined";
  } catch (err) {
    Sentry.captureException(
      err instanceof Error ? err : new Error(String(err)),
      { tags: { feature: "invites" } }
    );
    return "error";
  }
}

// Mirrors the server's window in accept_invite_by_email, so established
// accounts skip the call entirely.
const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Credits a new account to the invite that brought it in: by the code the
 * link left on this device, or else by the email the friend typed on the
 * invite web page before installing — the path for anyone who installed from
 * TestFlight, which drops the code. A code that failed to send wins over the
 * email next launch, so a network blip can't hand the credit to a different
 * invite.
 */
export async function creditInvite(user: User): Promise<void> {
  const isNewAccount =
    Date.now() - new Date(user.created_at).getTime() <= NEW_ACCOUNT_MS;
  // A fresh install's first launch runs the JS embedded in the binary, which
  // may predate the clipboard read, so the friend can sign up before it ever
  // runs. A new account gets the one read here instead, before redeeming.
  if (isNewAccount) await adoptClipboardInvite();
  const result = await flushPendingInvite();
  if (result === "credited" || result === "error") return;
  if (!isNewAccount) return;
  try {
    await acceptInviteByEmail();
  } catch (err) {
    Sentry.captureException(
      err instanceof Error ? err : new Error(String(err)),
      { tags: { feature: "invites" } }
    );
  }
}
