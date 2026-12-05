import AsyncStorage from "@react-native-async-storage/async-storage";
import type { User } from "@supabase/supabase-js";
import { flushPendingSignUpName, markPendingSignUpName } from "../signup-name";

jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock"
  )
);

const mockMaybeSingle = jest.fn();
const mockUpsert = jest.fn();
jest.mock("../supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }),
      upsert: (...args: unknown[]) => {
        mockUpsert(...args);
        return {
          select: () => ({ single: async () => ({ error: null }) }),
        };
      },
    }),
  },
}));

const user = { id: "user-1", email: "maya@example.com" } as User;

beforeEach(async () => {
  await AsyncStorage.clear();
  mockMaybeSingle.mockReset();
  mockUpsert.mockReset();
});

test("fills a NULL name for the account it was typed for", async () => {
  await markPendingSignUpName("Maya@Example.com", {
    first: "Mary Ann",
    last: "Smith",
  });
  mockMaybeSingle.mockResolvedValue({
    data: { first_name: null },
    error: null,
  });

  expect(await flushPendingSignUpName(user)).toBe(true);
  expect(mockUpsert).toHaveBeenCalledWith(
    {
      id: "user-1",
      first_name: "Mary Ann",
      last_name: "Smith",
      full_name: "Mary Ann Smith",
    },
    { onConflict: "id" }
  );
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

test("never overwrites an existing name", async () => {
  await markPendingSignUpName("maya@example.com", {
    first: "Someone",
    last: "Else",
  });
  mockMaybeSingle.mockResolvedValue({
    data: { first_name: "Maya" },
    error: null,
  });

  expect(await flushPendingSignUpName(user)).toBe(false);
  expect(mockUpsert).not.toHaveBeenCalled();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

test("leaves a marker for a different account untouched", async () => {
  await markPendingSignUpName("other@example.com", {
    first: "Other",
    last: "",
  });

  await flushPendingSignUpName(user);

  expect(mockMaybeSingle).not.toHaveBeenCalled();
  expect(await AsyncStorage.getAllKeys()).toHaveLength(1);
});

test("keeps the marker when the read fails, for a retry", async () => {
  await markPendingSignUpName("maya@example.com", { first: "Maya", last: "" });
  mockMaybeSingle.mockResolvedValue({ data: null, error: new Error("boom") });

  await flushPendingSignUpName(user);

  expect(mockUpsert).not.toHaveBeenCalled();
  expect(await AsyncStorage.getAllKeys()).toHaveLength(1);
});

test("splits a marker stored as one string by an older app version", async () => {
  await AsyncStorage.setItem(
    "begifted-pending-signup-name",
    JSON.stringify({ email: "maya@example.com", name: "Maya  Lin Jones" })
  );
  mockMaybeSingle.mockResolvedValue({
    data: { first_name: null },
    error: null,
  });

  expect(await flushPendingSignUpName(user)).toBe(true);
  expect(mockUpsert).toHaveBeenCalledWith(
    {
      id: "user-1",
      first_name: "Maya",
      last_name: "Lin Jones",
      full_name: "Maya Lin Jones",
    },
    { onConflict: "id" }
  );
});

test("never overwrites a profile that has only a last name", async () => {
  await markPendingSignUpName("maya@example.com", {
    first: "Someone",
    last: "Else",
  });
  mockMaybeSingle.mockResolvedValue({
    data: { first_name: null, last_name: "Lin" },
    error: null,
  });

  expect(await flushPendingSignUpName(user)).toBe(false);
  expect(mockUpsert).not.toHaveBeenCalled();
});
