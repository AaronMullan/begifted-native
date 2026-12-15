import { assertEquals } from "jsr:@std/assert@1";
import { deleteCustomerIoPerson } from "./customerio.ts";

const creds = { siteId: "site", trackApiKey: "key" };
const userId = "11111111-2222-3333-4444-555555555555";

function stub(status: number, body = "") {
  const calls: { url: string; method?: string; auth?: string }[] = [];
  const fetchFn = (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method,
      auth: (init?.headers as Record<string, string>).Authorization,
    });
    return Promise.resolve(new Response(body, { status }));
  };
  return { calls, fetchFn: fetchFn as typeof fetch };
}

Deno.test(
  "deletes the person by user id with Track API basic auth",
  async () => {
    const { calls, fetchFn } = stub(200);
    assertEquals(await deleteCustomerIoPerson(userId, creds, fetchFn, 0), null);
    const call = {
      url: `https://track.customer.io/api/v1/customers/${userId}`,
      method: "DELETE",
      auth: `Basic ${btoa("site:key")}`,
    };
    assertEquals(calls, [call, call]);
  }
);

Deno.test("a person Customer.io never had is not an error", async () => {
  const { fetchFn } = stub(404);
  assertEquals(await deleteCustomerIoPerson(userId, creds, fetchFn, 0), null);
});

Deno.test("returns the failure instead of throwing", async () => {
  const { fetchFn } = stub(500, "boom");
  assertEquals(
    await deleteCustomerIoPerson(userId, creds, fetchFn, 0),
    "500 boom"
  );
  const throwing = (() => Promise.reject(new Error("offline"))) as typeof fetch;
  assertEquals(
    await deleteCustomerIoPerson(userId, creds, throwing, 0),
    "offline"
  );
});

Deno.test("reports missing credentials without calling out", async () => {
  const { calls, fetchFn } = stub(200);
  assertEquals(
    await deleteCustomerIoPerson(
      userId,
      { siteId: "", trackApiKey: "" },
      fetchFn
    ),
    "Customer.io credentials are not configured"
  );
  assertEquals(calls.length, 0);
});

Deno.test("a failed first attempt is cleared by the second", async () => {
  const statuses = [500, 200];
  const fetchFn = (() =>
    Promise.resolve(
      new Response("", { status: statuses.shift() })
    )) as typeof fetch;
  assertEquals(await deleteCustomerIoPerson(userId, creds, fetchFn, 0), null);
});
