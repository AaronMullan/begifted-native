type Fetch = typeof fetch;

export type CustomerIoCredentials = { siteId: string; trackApiKey: string };

const TRACK_API_BASE = "https://track.customer.io/api/v1";

// Deletes the person customerio-sync identifies by Supabase user id. Returns
// an error message, or null once Customer.io holds no person under that id
// (a 404 counts: there was nothing to delete). Never throws, so a Customer.io
// outage can't fail an account deletion that has already happened.
export async function deleteCustomerIoPerson(
  userId: string,
  creds: CustomerIoCredentials,
  fetchFn: Fetch = fetch
): Promise<string | null> {
  if (!creds.siteId || !creds.trackApiKey) {
    return "Customer.io credentials are not configured";
  }
  try {
    const res = await fetchFn(
      `${TRACK_API_BASE}/customers/${encodeURIComponent(userId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Basic ${btoa(`${creds.siteId}:${creds.trackApiKey}`)}`,
        },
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
