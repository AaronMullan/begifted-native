import {
  QueryClient,
  dehydrate,
  hydrate,
  onlineManager,
} from "@tanstack/react-query";
import { persistOptions } from "../query-persister";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock"
  )
);

describe("persistOptions", () => {
  afterEach(() => onlineManager.setOnline(true));

  it("does not persist a query still waiting on its first fetch", async () => {
    onlineManager.setOnline(false);
    // Infinite gcTime leaves no timers behind to keep jest alive.
    const noGc = { defaultOptions: { queries: { gcTime: Infinity } } };
    const client = new QueryClient(noGc);
    void client.prefetchQuery({
      queryKey: ["signedPhoto", "avatars", "u1/1.jpg"],
      queryFn: async () => "https://signed",
    });
    client.setQueryData(["profile", "u1"], { id: "u1" });

    const dehydrated = JSON.parse(
      JSON.stringify(dehydrate(client, persistOptions.dehydrateOptions))
    );
    expect(() => hydrate(new QueryClient(noGc), dehydrated)).not.toThrow();
    expect(
      dehydrated.queries.map((q: { queryKey: unknown[] }) => q.queryKey[0])
    ).toEqual(["profile"]);
    client.clear();
  });
});
