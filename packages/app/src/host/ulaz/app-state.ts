import { createApi, type ApiOptions } from "@/client/api";

/** Whether the operator lets the app run (DIZ-ULAZ-D; the switch itself is OPER-PREKIDAC, /operater/prekidac-aplikacije). */
export type AppState = { kind: "running" } | { kind: "stopped"; reason?: string };

/**
 * OPER-PREKIDAC: the public read of the switch (platform.app-state.get, SRV-STANJE-APP) through the shared client.
 * Stopped, the entry screen shows the operator's message for the users (never the reason of the log, which the
 * public route does not carry). A failed read lets the user in: the server refuses work itself while the app is
 * stopped. In development `?ulaz=zaustavljeno` shows the stopped screen without a server.
 */
export async function readAppState(options?: ApiOptions): Promise<AppState> {
  if (process.env.NODE_ENV === "development" && new URLSearchParams(globalThis.location?.search).get("ulaz") === "zaustavljeno") {
    return { kind: "stopped", reason: "Izmišljeno održavanje baze, do 22:00." };
  }
  try {
    const result = await createApi(options)("platform.app-state.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok || result.body.state !== "stopped") return { kind: "running" };
    return result.body.message === null ? { kind: "stopped" } : { kind: "stopped", reason: result.body.message };
  } catch {
    return { kind: "running" };
  }
}
