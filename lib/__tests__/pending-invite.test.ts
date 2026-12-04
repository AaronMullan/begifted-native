import AsyncStorage from "@react-native-async-storage/async-storage";
import { inviteCodeFromLink } from "../api/invites";
import type { User } from "@supabase/supabase-js";
import {
  adoptClipboardInvite,
  creditInvite,
  setPendingInviteCode,
} from "../pending-invite";

jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock"
  )
);
const mockRpc = jest.fn();
jest.mock("../supabase", () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
  supabaseAnonKey: "anon",
  supabaseUrl: "https://example.supabase.co",
}));

const mockHasUrl = jest.fn();
const mockGetUrl = jest.fn();
jest.mock("expo-clipboard", () => ({
  hasUrlAsync: () => mockHasUrl(),
  getUrlAsync: () => mockGetUrl(),
}));

const PENDING_KEY = "begifted-pending-invite-code";
const LINK = "https://begifted.vercel.app/open/invite?code=abc123";

beforeEach(async () => {
  await AsyncStorage.clear();
  mockHasUrl.mockReset();
  mockGetUrl.mockReset();
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: true, error: null });
});

test("keeps the code from an invite link on the clipboard", async () => {
  mockHasUrl.mockResolvedValue(true);
  mockGetUrl.mockResolvedValue(LINK);

  await adoptClipboardInvite();

  expect(await AsyncStorage.getItem(PENDING_KEY)).toBe("abc123");
});

test("reads the clipboard only once", async () => {
  mockHasUrl.mockResolvedValue(true);
  mockGetUrl.mockResolvedValue(null);
  await adoptClipboardInvite();
  await adoptClipboardInvite();

  expect(mockHasUrl).toHaveBeenCalledTimes(1);
  expect(mockGetUrl).toHaveBeenCalledTimes(1);
});

test("never prompts when the clipboard holds no URL", async () => {
  mockHasUrl.mockResolvedValue(false);

  await adoptClipboardInvite();

  expect(mockGetUrl).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
});

test("a code left by an opened link wins over the clipboard", async () => {
  await setPendingInviteCode("from-link");
  mockHasUrl.mockResolvedValue(true);
  mockGetUrl.mockResolvedValue(LINK);

  await adoptClipboardInvite();

  expect(mockHasUrl).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(PENDING_KEY)).toBe("from-link");
});

test("ignores other URLs", async () => {
  mockHasUrl.mockResolvedValue(true);
  mockGetUrl.mockResolvedValue("https://example.com/open/invite?code=abc");

  await adoptClipboardInvite();

  expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
});

test.each([
  [LINK, "abc123"],
  ["https://begifted.vercel.app/open/invite/?utm=x&code=a%20b#frag", "a b"],
  ["  " + LINK + "\n", "abc123"],
  ["https://begifted.vercel.app/open/invite?code=", null],
  ["https://begifted.vercel.app/open/invite?xcode=abc", null],
  ["https://begifted.vercel.app/open/add-person?code=abc", null],
  ["https://begifted.vercel.app.evil.com/open/invite?code=abc", null],
])("inviteCodeFromLink(%j)", (url, expected) => {
  expect(inviteCodeFromLink(url)).toBe(expected);
});

const DAY = 24 * 60 * 60 * 1000;
const userCreated = (msAgo: number) =>
  ({
    id: "user-1",
    created_at: new Date(Date.now() - msAgo).toISOString(),
  }) as User;

test("a new account that missed the first-launch read redeems the clipboard code", async () => {
  mockHasUrl.mockResolvedValue(true);
  mockGetUrl.mockResolvedValue(LINK);

  await creditInvite(userCreated(DAY));

  expect(mockRpc).toHaveBeenCalledWith("accept_invite", {
    invite_code: "abc123",
  });
});

test("an established account never reads the clipboard", async () => {
  mockHasUrl.mockResolvedValue(true);
  mockGetUrl.mockResolvedValue(LINK);

  await creditInvite(userCreated(30 * DAY));

  expect(mockHasUrl).not.toHaveBeenCalled();
  expect(mockRpc).not.toHaveBeenCalled();
});
