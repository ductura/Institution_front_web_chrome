import { browserTransport, createApi } from "@/client/api";

// A single confirmation owns one fresh GET and at most one conditional
// DELETE. An older server must never receive an unconditional fallback.
export function confirmationApi(expected: string, signal: AbortSignal, transport = browserTransport) {
  let verifiedUrl: string | undefined;
  return createApi({ fetchImpl: async (input, init) => {
    const url = String(input);
    if (init?.method === "GET") {
      verifiedUrl = undefined;
      const response = await transport(input, { ...init, signal, cache: "no-store" });
      if (response.status === 200 && response.headers.get("Ductura-Link-Guard") === "1") verifiedUrl = url;
      return response;
    }
    if (init?.method !== "DELETE" || signal.aborted || !expected || verifiedUrl !== url) {
      throw new Error("Unconfirmed add-in link");
    }
    verifiedUrl = undefined;
    const headers = new Headers(init.headers);
    headers.set("Ductura-Expected-Link-Id", expected);
    return transport(input, { ...init, headers });
  } });
}
