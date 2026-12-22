// ARH-G3: how the peer review and the code tests of both roles tell a signed-out, a not-found and a lost answer apart.
const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);
export const isSignedOut = (r: { readonly code: string }) => SIGNED_OUT.has(r.code);
export const isNotFound = (r: { readonly status: number; readonly code: string }) => r.status === 404 || r.code === "not_found";

/** The client rejects when the connection drops or the body cannot be read: "unavailable" for a read, "unknown" for a write. */
export async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch {
    return null;
  }
}
