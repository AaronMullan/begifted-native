import { act, renderHook } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSubmitGiftFeedback } from "../use-submit-gift-feedback";
import { queryKeys } from "../../lib/query-keys";

jest.mock("../../lib/api", () => ({
  backfillScopeKey: (recipientId: string, occasionId?: string | null) =>
    occasionId ? `${recipientId}:${occasionId}` : recipientId,
  insertGiftFeedback: jest.fn(async (input: { user_id: string }) => ({
    user_id: input.user_id,
  })),
  triggerGiftBackfill: jest.fn(async () => false),
  BACKFILL_MAX_MS: 6 * 60 * 1000,
  GIFT_REMOVAL_ACTIONS: ["not_for_them"],
}));
jest.mock("../use-auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("../../lib/edge-retry", () => ({
  invokeWithRetry: jest.fn(async () => ({ error: null })),
}));

const submit = async (action: "chose" | "gift_feedback") => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.occasions("u1"), []);
  queryClient.setQueryData(queryKeys.allOccasions("u1"), []);
  const hook = await renderHook(() => useSubmitGiftFeedback(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  await act(async () => {
    await hook.result.current.mutateAsync({
      recipientId: "r1",
      giftSuggestionId: "g1",
      action,
      occasionId: "o1",
    });
  });
  return queryClient;
};

const isStale = (queryClient: QueryClient, key: readonly unknown[]) =>
  queryClient.getQueryState(key)?.isInvalidated;

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

test("choosing a gift marks the occasion lists stale so Home rereads them", async () => {
  const queryClient = await submit("chose");
  expect(isStale(queryClient, queryKeys.occasions("u1"))).toBe(true);
  expect(isStale(queryClient, queryKeys.allOccasions("u1"))).toBe(true);
});

test("feedback that is not a choice leaves the occasion lists alone", async () => {
  const queryClient = await submit("gift_feedback");
  expect(isStale(queryClient, queryKeys.occasions("u1"))).toBe(false);
});
