import { act, renderHook } from "@testing-library/react-native";
import { useAddRecipientFlow } from "../use-add-recipient-flow";
import { clearAddRecipientDraft } from "../../lib/add-recipient-draft";
import type { AddRecipientDraft } from "../../lib/add-recipient-draft";
import { invokeWithRetry } from "../../lib/edge-retry";

jest.mock("../../lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: { access_token: "t" } },
      })),
    },
    functions: { invoke: jest.fn() },
    from: jest.fn(),
  },
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock"
  )
);
jest.mock("../../lib/edge-retry", () => ({ invokeWithRetry: jest.fn() }));
jest.mock("../../lib/api", () => ({
  logProductEvent: jest.fn(),
  logProductEvents: jest.fn(),
}));
jest.mock("../../lib/recipient-photo", () => ({
  uploadRecipientPhoto: jest.fn(),
}));
jest.mock("../../components/GlobalSnackbar", () => ({
  showSnackbar: jest.fn(),
}));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn() }),
}));
jest.mock("@sentry/react-native", () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
}));

const invoke = invokeWithRetry as jest.Mock;

function renderFlow(resume: AddRecipientDraft | null = null) {
  return renderHook(() =>
    useAddRecipientFlow(
      "user-1",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { resume, persist: true }
    )
  );
}

// The review screen saves what this hook holds after the chat, so anything the
// extraction returned and the hook left out never reaches the saved person.
describe("Add Person finishing the chat", () => {
  let clock = 1_800_000_000_000;
  beforeEach(() => {
    invoke.mockReset();
    clearAddRecipientDraft();
    jest.spyOn(Date, "now").mockImplementation(() => (clock += 10));
  });

  it("keeps what the giver ruled out and what the person already owns", async () => {
    invoke.mockResolvedValueOnce({
      data: { reply: "What is the occasion?", suggestions: [] },
      error: null,
    });
    invoke.mockResolvedValueOnce({
      data: {
        extractedData: {
          name: "Arthur",
          relationship_type: "Father in law",
          interests: ["opera", "well read"],
          already_owns: ["too many books"],
          avoid: ["books"],
        },
      },
      error: null,
    });
    const { result } = await renderFlow();

    await act(async () => {
      await result.current.sendMessage(
        "My father in law Arthur. He's well read but I don't want to buy him a book."
      );
    });
    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.handleFinishConversation();
    });

    expect(outcome).toBe("ready");
    expect(result.current.extractedData?.avoid).toEqual(["books"]);
    expect(result.current.extractedData?.already_owns).toEqual([
      "too many books",
    ]);
  });
});
