import { assertEquals } from "jsr:@std/assert@1";
import { anonymizeGenerationRuns, scrubIds } from "./generation-runs.ts";

const userId = "11111111-2222-3333-4444-555555555555";
const recipientId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

Deno.test("scrubIds removes a quoted ID and keeps the rest", () => {
  assertEquals(
    scrubIds(`capacity read failed for ${recipientId}: Gateway Timeout`),
    "capacity read failed for [removed]: Gateway Timeout"
  );
  assertEquals(scrubIds("model_no_results"), "model_no_results");
});

type Call = {
  op: string;
  values?: unknown;
  filters: [string, string, unknown][];
};

function fakeAdmin(
  rows: { run_id: string; status_reason: string }[],
  failOn?: string
) {
  const calls: Call[] = [];
  const admin = {
    from(_table: string) {
      const call: Call = { op: "", filters: [] };
      const result = () => {
        calls.push(call);
        if (failOn === call.op)
          return { data: null, error: { message: "boom" } };
        return { data: call.op === "select" ? rows : null, error: null };
      };
      const builder = {
        select(_cols: string) {
          call.op = "select";
          return builder;
        },
        update(values: unknown) {
          call.op = "update";
          call.values = values;
          return builder;
        },
        eq(column: string, value: unknown) {
          call.filters.push(["eq", column, value]);
          return builder;
        },
        like(column: string, value: unknown) {
          call.filters.push(["like", column, value]);
          return builder;
        },
        then(resolve: (value: unknown) => void) {
          resolve(result());
        },
      };
      return builder;
    },
  };
  return { admin, calls };
}

Deno.test("scrubs quoted reasons, then clears the three IDs", async () => {
  const { admin, calls } = fakeAdmin([
    {
      run_id: "run-1",
      status_reason: `capacity read failed for ${recipientId}`,
    },
    { run_id: "run-2", status_reason: "a-b-c-d-e" },
  ]);
  assertEquals(await anonymizeGenerationRuns(admin, userId), null);
  assertEquals(
    calls.filter((c) => c.op === "update"),
    [
      {
        op: "update",
        values: { status_reason: "capacity read failed for [removed]" },
        filters: [["eq", "run_id", "run-1"]],
      },
      {
        op: "update",
        values: { user_id: null, recipient_id: null, occasion_id: null },
        filters: [["eq", "user_id", userId]],
      },
    ]
  );
});

Deno.test("a failed read leaves the IDs in place and reports it", async () => {
  const { admin, calls } = fakeAdmin([], "select");
  assertEquals(await anonymizeGenerationRuns(admin, userId), "boom");
  assertEquals(calls.filter((c) => c.op === "update").length, 0);
});
