import { expect, it, vi } from "vitest";
import { me } from "../../e2e/fixtures/me";
import { hasEnded } from "../../../../src/client/session-marks";
import { notePerson, readShellSession, shellSession } from "./shell-session";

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

function memory() {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
}
const [FIRST, SECOND, THIRD] = ["1", "2", "3"].map((digit) => digit.repeat(64)) as [string, string, string];
const [ONE, OTHER] = ["c".repeat(64), "d".repeat(64)] as const;

it("ends every session of the earlier person once another person's page is read", () => {
  const store = memory();
  const announced: string[] = [];
  const note = (scope: string, tag: string, at: number) => notePerson(scope, { tag, at }, store, (ended) => announced.push(ended));
  note(ONE, FIRST, 1);
  note(ONE, SECOND, 2);
  expect(announced, "a new session of the same person").toEqual([]);
  expect(hasEnded(store, { tag: FIRST, at: 1 })).toBe(false);
  note(OTHER, THIRD, 3);
  expect(announced).toEqual([FIRST, SECOND]);
  expect(hasEnded(store, { tag: FIRST, at: 1 })).toBe(true);
  expect(hasEnded(store, { tag: SECOND, at: 2 })).toBe(true);
  expect(hasEnded(store, { tag: THIRD, at: 3 })).toBe(false);
});

it("never ends the session it has just read", () => {
  const store = memory();
  const announce = vi.fn();
  notePerson(ONE, { tag: FIRST, at: 1 }, store, announce);
  notePerson(OTHER, { tag: FIRST, at: 2 }, store, announce);
  expect(announce).not.toHaveBeenCalled();
  expect(hasEnded(store, { tag: FIRST, at: 2 })).toBe(false);
});

it("a late answer for the earlier person ends nobody", () => {
  const store = memory();
  const announce = vi.fn();
  notePerson(OTHER, { tag: THIRD, at: 3 }, store, announce);
  notePerson(ONE, { tag: FIRST, at: 1 }, store, announce);
  expect(announce).not.toHaveBeenCalled();
  expect(hasEnded(store, { tag: THIRD, at: 3 })).toBe(false);
});

it("storage that refuses or holds something else stops nothing", () => {
  const announce = vi.fn();
  notePerson(ONE, { tag: FIRST, at: 1 }, null, announce);
  const full = { ...memory(), setItem: () => { throw new Error("full"); } };
  expect(() => notePerson(ONE, { tag: FIRST, at: 1 }, full, announce)).not.toThrow();
  const odd = memory();
  odd.setItem("ductus-session-person", "[1");
  notePerson(ONE, { tag: FIRST, at: 1 }, odd, announce);
  expect(announce).not.toHaveBeenCalled();
});
