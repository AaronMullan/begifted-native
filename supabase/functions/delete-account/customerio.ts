type Fetch = typeof fetch;

export type CustomerIoCredentials = { siteId: string; trackApiKey: string };

const TRACK_API_BASE = "https://track.customer.io/api/v1";
// The account is already deleted when this runs and the client is waiting on
// the response, so a stalled Customer.io must not hold it open.
const REQUEST_TIMEOUT_MS = 5000;
// customerio-sync checks the auth user once, then writes. A sync that passed
// that check just before the auth user was deleted can re-create the person
// after the first delete; the second removes it again if that write has landed
// by then, which a sync slowed by a degraded Customer.io may not have.
const SETTLE_MS = 3000;

// Deletes the person customerio-sync identifies by Supabase user id. Returns
// an error message, or null once Customer.io holds no person under that id
// (a 404 counts: there was nothing to delete). Never throws, so a Customer.io
// outage can't fail an account deletion that has already happened.
export async function deleteCustomerIoPerson(
  userId: string,
  creds: CustomerIoCredentials,
  fetchFn: Fetch = fetch,
  settleMs = SETTLE_MS
): Promise<string | null> {
  if (!creds.siteId || !creds.trackApiKey) {
    return "Customer.io credentials are not configured";
  }
  // Only the second result decides: it is the one that runs last.
  const first = await deleteOnce(userId, creds, fetchFn);
  if (first) {
    console.warn(`[delete-account] Customer.io first delete failed: ${first}`);
  }
  await new Promise((resolve) => setTimeout(resolve, settleMs));
  return await deleteOnce(userId, creds, fetchFn);
}

async function deleteOnce(
  userId: string,
  creds: CustomerIoCredentials,
  fetchFn: Fetch
): Promise<string | null> {
  try {
    const res = await fetchFn(
      `${TRACK_API_BASE}/customers/${encodeURIComponent(userId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Basic ${btoa(`${creds.siteId}:${creds.trackApiKey}`)}`,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }
    );
    if (res.ok || res.status === 404) {
      await res.body?.cancel();
      return null;
    }
    return `${res.status} ${await res.text()}`;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}
