// ED-CIJELI (decision 16): only what the server really serves is shown; a missing part stays null.
import { describe, expect, it } from "vitest";

import { readRealRules } from "./assignment-rules-read";

const cfg = (kind: "ok" | "unavailable") => async () => (kind === "ok"
  ? { kind: "ok", config: { enabledCheckIds: ["a", "b"], lektaProfileId: "l-1" } } as const
  : { kind: "unavailable" } as const);

describe("readRealRules", () => {
  it("combines the word range with the text-check config", async () => {
    const out = await readRealRules("a-1", async () => ({ ok: true, body: { wordRange: { min: 500, max: 900 } } }), cfg("ok"));
    expect(out).toEqual({ wordRange: { min: 500, max: 900 }, enabledChecks: 2, lektaProfileId: "l-1" });
  });
  it("keeps an open maximum and a missing config as null", async () => {
    const out = await readRealRules("a-1", async () => ({ ok: true, body: { wordRange: { min: 300, max: null } } }), cfg("unavailable"));
    expect(out).toEqual({ wordRange: { min: 300, max: null }, enabledChecks: null, lektaProfileId: null });
  });
  it("is null when neither route answers", async () => {
    expect(await readRealRules("a-1", async () => ({ ok: false }), cfg("unavailable"))).toBeNull();
    expect(await readRealRules("a-1", async () => { throw new Error("x"); }, cfg("unavailable"))).toBeNull();
  });
});
