import { expect, it } from "vitest";
import { studioAi } from "./studio-ai";
import type { StudioBlock } from "./studio-package";

const at = "2026-12-22T10:15:00.000Z";
const read = (ai: unknown, kind: StudioBlock["kind"] = "image") => studioAi({ kind, data: { ai } });

it("reads every stated drawing and ignores fields it does not know", () => {
  expect(read([{ tool: "Primjer alata", at, prompt: "Nacrtaj krug.\n---\nIspravi.", id: 4 }, { tool: "Drugi", at }]))
    .toEqual({ rows: [{ tool: "Primjer alata", at, prompt: "Nacrtaj krug.\n---\nIspravi." }, { tool: "Drugi", at }], unreadable: false });
  expect(read([{ tool: "a".repeat(60), at, prompt: "b".repeat(12_000) }], "model")?.unreadable).toBe(false);
});

it("says nothing when the package states nothing", () => {
  expect(studioAi({ kind: "image", data: {} })).toBeNull();
  expect(read([{ tool: "Alat", at }], "text")).toBeNull();
});

it.each([
  null, [], "Alat", {}, [null], [{ at }], [{ tool: " ", at }], [{ tool: "a".repeat(61), at }], [{ tool: "Alat" }],
  [{ tool: "Alat", at: "jučer" }], [{ tool: "Alat", at: "2026-13-40T10:15:00Z" }],
  [{ tool: "Alat", at, prompt: 1 }], [{ tool: "Alat", at, prompt: "b".repeat(12_001) }],
])("never presents an invalid statement as readable: %j", (ai) => {
  expect(read(ai)).toEqual({ rows: [], unreadable: true });
});

it("keeps the valid statements next to an invalid one", () => {
  expect(read([{ tool: "Alat", at }, { tool: 5, at }])).toEqual({ rows: [{ tool: "Alat", at }], unreadable: true });
});
