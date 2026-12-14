export type StripeMode = "live" | "test";

export type StripeKeys = { live?: string; test?: string };

// `mode` is null when no webhook event records the customer's livemode; the
// customer is then looked up under every mode.
export type StripeCustomerRef = { id: string; mode: StripeMode | null };

type Fetch = typeof fetch;

// Deleting a Stripe customer also cancels its active subscriptions at once,
// so this both stops billing and removes the stored email and card. Throws if
// any customer might still exist, so the caller can stop before deleting data.
export async function deleteStripeCustomers(
  refs: StripeCustomerRef[],
  keys: StripeKeys,
  fetchFn: Fetch = fetch
): Promise<void> {
  for (const ref of refs) {
    await deleteCustomer(ref, keys, fetchFn);
  }
}

async function deleteCustomer(
  ref: StripeCustomerRef,
  keys: StripeKeys,
  fetchFn: Fetch
): Promise<void> {
  const modes: StripeMode[] = ref.mode ? [ref.mode] : ["live", "test"];
  let unconfigured: StripeMode | null = null;
  for (const mode of modes) {
    const key = keys[mode];
    if (!key) {
      unconfigured = mode;
      continue;
    }
    const res = await fetchFn(
      `https://api.stripe.com/v1/customers/${encodeURIComponent(ref.id)}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${key}` } }
    );
    if (res.ok) return;
    const body = await res.json().catch(() => ({}));
    const code: string | undefined = body?.error?.code;
    // Already deleted, or it belongs to the other mode.
    if (res.status === 404 && code === "resource_missing") continue;
    throw new Error(
      `Stripe ${mode} customer delete failed: ${res.status} ${code ?? ""}`.trim()
    );
  }
  // Not found under the keys we have says nothing about the mode we lack.
  if (unconfigured) {
    throw new Error(`Stripe ${unconfigured} secret key is not configured`);
  }
}

// An exact, case-insensitive match for PostgREST's ilike: `_` is common in
// emails and would otherwise match any character.
export function ilikeExact(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
