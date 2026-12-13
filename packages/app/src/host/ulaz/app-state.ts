import { createApi, type ApiOptions } from "@/client/api";

/** Whether the operator lets the app run (DIZ-ULAZ-D; the switch itself is OPER-PREKIDAC, /operater/prekidac-aplikacije). */
export type AppState = { kind: "running" } | { kind: "stopped"; reason?: string };

/** How long the entry screen waits for the switch before it lets the user in; a slow server never keeps the app shut. */
export const APP_STATE_WAIT_MS = 4000;

/**
 * OPER-PREKIDAC: the public read of the switch (platform.app-state.get, SRV-STANJE-APP) through the shared client.
 * Stopped, the entry screen shows the operator's message for the users (never the reason of the log, which the
 * public route does not carry). A failed or late read lets the user in: the server refuses work itself while the
 * app is stopped. In development `?ulaz=zaustavljeno` shows the stopped screen without a server.
 */
export async function readAppState(options?: ApiOptions, waitMs: number = APP_STATE_WAIT_MS): Promise<AppState> {
  if (process.env.NODE_ENV === "development" && new URLSearchParams(globalThis.location?.search).get("ulaz") === "zaustavljeno") {
    return { kind: "stopped", reason: "Izmišljeno održavanje baze, do 22:00." };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<AppState>((done) => { timer = setTimeout(() => done({ kind: "running" }), waitMs); });
  try {
    return await Promise.race([read(options), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function read(options: ApiOptions | undefined): Promise<AppState> {
  try {
    const result = await createApi(options)("platform.app-state.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok || result.body.state !== "stopped") return { kind: "running" };
    return result.body.message === null ? { kind: "stopped" } : { kind: "stopped", reason: result.body.message };
  } catch {
    return { kind: "running" };
  }
}
