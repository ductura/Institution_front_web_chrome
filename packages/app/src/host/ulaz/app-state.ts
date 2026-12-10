/** Whether the operator lets the app run (DIZ-ULAZ-D; the stop itself is OPER-PREKIDAC). */
export type AppState = { kind: "running" } | { kind: "stopped"; reason: string };

/**
 * Until SRV-STANJE-APP gives its contract the app always runs. The read stays behind this function, so the route
 * replaces only its body. A failed read lets the user in: the server refuses work itself while the app is stopped.
 * In development `?ulaz=zaustavljeno` shows the stopped screen, to look at it before the route exists.
 */
export async function readAppState(): Promise<AppState> {
  if (process.env.NODE_ENV === "development" && new URLSearchParams(globalThis.location?.search).get("ulaz") === "zaustavljeno") {
    return { kind: "stopped", reason: "Izmišljeno održavanje baze, do 22:00." };
  }
  return { kind: "running" };
}
