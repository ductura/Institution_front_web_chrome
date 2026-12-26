import { expect, it, vi } from "vitest";
import { me } from "../../e2e/fixtures/me";
import { readShellSession, shellSession } from "./shell-session";

// Invented tags only.
const TAG = "a".repeat(64);
const answer = (status: number, body: unknown) => (async () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as typeof fetch;

it("keeps the mark of the session the shell read, and drops it once there is none", async () => {
  const signedIn = answer(200, me({ roles: ["teacher"], sessionTag: TAG }));
  vi.stubGlobal("location", { origin: "https://ductura.example.invalid" });
  expect((await readShellSession(signedIn)).kind).toBe("signedIn");
  expect(shellSession()?.tag).toBe(TAG);
  await readShellSession(answer(401, { error: "unauthorized", code: "unauthorized" }));
  expect(shellSession()).toBeNull();
});
