import { expect, it, vi } from "vitest";

import type { EventExplanation, EventExplanationsPort, ExplanationSend } from "../../../../../../src/client/event-explanations";
import { cleanText, problemOf, sendExplanation, trailsOf } from "./explanations";

const row = (id: string, supersedes: string | null = null, more: Partial<EventExplanation> = {}): EventExplanation =>
  ({ id, eventId: "e/1", context: "own_notes", text: null, supersedes, createdAt: "2026-11-20T10:00:00.000Z", ...more });
const DRAFT = { context: "dictated", text: "Diktirao sam. " } as const;
const port = (answer: ExplanationSend, rows: readonly EventExplanation[] | null = []): EventExplanationsPort & { send: ReturnType<typeof vi.fn> } =>
  ({ send: vi.fn(async () => answer), list: async () => (rows === null ? { kind: "unavailable" } : { kind: "ok", rows }) });

it("puts the newest of a trail first and leaves the note of a sign out", () => {
  const trails = trailsOf([row("a"), row("b", "a"), row("c", "b"), row("x", null, { eventId: "e/2" }), row("s", null, { eventId: "paste-sign/1" })]);
  expect(trails.get("e/1")!.now.id).toBe("c");
  expect(trails.get("e/1")!.earlier.map((r) => r.id)).toEqual(["b", "a"]);
  expect([...trails.keys()]).toEqual(["e/1", "e/2"]);
});

it("names the explanation it replaces and sends the text as the server takes it", async () => {
  const p = port({ kind: "ok", row: row("b", "a") });
  expect(await sendExplanation(p, "d", "e/1", DRAFT, row("a"))).toMatchObject({ kind: "saved", added: { id: "b" } });
  expect(p.send).toHaveBeenCalledWith("d", { eventId: "e/1", context: "dictated", text: "Diktirao sam.", supersedes: "a" });
  expect(cleanText(" a\r\nc\u030C\t ")).toBe("a\nč");
});

it("takes a lost or repeated answer as saved only when the newest says the same and is not the one before", async () => {
  const mine = row("b", "a", { context: "dictated", text: "Diktirao sam." });
  for (const kind of ["unknown", "moved"] as const) {
    const p = port({ kind }, [row("a"), mine]);
    expect((await sendExplanation(p, "d", "e/1", DRAFT, row("a"))).kind).toBe("saved");
    expect(p.send).toHaveBeenCalledTimes(1);
  }
  expect((await sendExplanation(port({ kind: "unknown" }, [row("a")]), "d", "e/1", DRAFT, row("a"))).kind).toBe("unknown");
  expect((await sendExplanation(port({ kind: "unknown" }, null), "d", "e/1", DRAFT, null)).kind).toBe("unknown");
});

it("writes nothing over an explanation from another tab and brings it", async () => {
  const other = row("b", "a", { text: "Iz druge kartice." });
  expect(await sendExplanation(port({ kind: "moved" }, [row("a"), other]), "d", "e/1", DRAFT, row("a"))).toEqual({ kind: "moved", rows: [row("a"), other] });
});

it("says what is wrong before anything is sent", () => {
  expect(problemOf({ context: null, text: "a" }, null)).toBe("choose");
  expect(problemOf({ context: "other", text: " \n" }, null)).toBe("needsText");
  expect(problemOf({ context: "dictated", text: "🙂".repeat(1000) }, null)).toBeNull();
  expect(problemOf({ context: "dictated", text: "🙂".repeat(1001) }, null)).toBe("tooLong");
  expect(problemOf({ context: "dictated", text: "a\u202Eb" }, null)).toBe("characters");
  expect(problemOf({ context: "own_notes", text: " " }, row("a"))).toBe("same");
});
