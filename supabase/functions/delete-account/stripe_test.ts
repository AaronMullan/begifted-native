import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { deleteStripeCustomers, ilikeExact } from "./stripe.ts";

type Call = { url: string; key: string };

function stripeStub(
  responses: Record<string, { status: number; code?: string }>
) {
  const calls: Call[] = [];
  const fetchFn = (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const key = String(
      (init?.headers as Record<string, string>).Authorization
    ).replace("Bearer ", "");
    calls.push({ url, key });
    const r = responses[key] ?? { status: 404, code: "resource_missing" };
    const body =
      r.status < 300 ? { deleted: true } : { error: { code: r.code } };
    return Promise.resolve(
      new Response(JSON.stringify(body), { status: r.status })
    );
  };
  return { calls, fetchFn: fetchFn as typeof fetch };
}

Deno.test("deletes a customer with its recorded mode's key only", async () => {
  const { calls, fetchFn } = stripeStub({ sk_test: { status: 200 } });
  await deleteStripeCustomers(
    [{ id: "cus_1", mode: "test" }],
    { live: "sk_live", test: "sk_test" },
    fetchFn
  );
  assertEquals(calls, [
    { url: "https://api.stripe.com/v1/customers/cus_1", key: "sk_test" },
  ]);
});

Deno.test("an unknown mode tries live, then test", async () => {
  const { calls, fetchFn } = stripeStub({ sk_test: { status: 200 } });
  await deleteStripeCustomers(
    [{ id: "cus_1", mode: null }],
    { live: "sk_live", test: "sk_test" },
    fetchFn
  );
  assertEquals(
    calls.map((c) => c.key),
    ["sk_live", "sk_test"]
  );
});

Deno.test("a customer already gone counts as deleted", async () => {
  const { fetchFn } = stripeStub({});
  await deleteStripeCustomers(
    [{ id: "cus_1", mode: "live" }],
    { live: "sk_live" },
    fetchFn
  );
});

Deno.test("any other Stripe error throws", async () => {
  const { fetchFn } = stripeStub({
    sk_test: { status: 401, code: "api_key_expired" },
  });
  await assertRejects(
    () =>
      deleteStripeCustomers(
        [{ id: "cus_1", mode: "test" }],
        { test: "sk_test" },
        fetchFn
      ),
    Error,
    "api_key_expired"
  );
});

Deno.test("a missing key for the recorded mode throws", async () => {
  const { calls, fetchFn } = stripeStub({});
  await assertRejects(
    () =>
      deleteStripeCustomers(
        [{ id: "cus_1", mode: "live" }],
        { test: "sk_test" },
        fetchFn
      ),
    Error,
    "live secret key is not configured"
  );
  assertEquals(calls, []);
});

Deno.test("unknown mode, missing from test, no live key: throws", async () => {
  const { fetchFn } = stripeStub({});
  await assertRejects(
    () =>
      deleteStripeCustomers(
        [{ id: "cus_1", mode: null }],
        { test: "sk_test" },
        fetchFn
      ),
    Error,
    "live secret key is not configured"
  );
});

Deno.test("unknown mode found under the key we have: no error", async () => {
  const { fetchFn } = stripeStub({ sk_test: { status: 200 } });
  await deleteStripeCustomers(
    [{ id: "cus_1", mode: null }],
    { test: "sk_test" },
    fetchFn
  );
});

Deno.test("ilikeExact escapes pattern characters", () => {
  assertEquals(
    ilikeExact("first_last%1\\@x.com"),
    "first\\_last\\%1\\\\@x.com"
  );
});
