import { describe, expect, it } from "vitest";

import { checksView, choiceOpen, type CheckInput } from "./checks-model";

const fine: CheckInput = { declaration: "confirmed", conversations: 2, places: 0, pastes: 0, format: 0, online: true, choosing: false };
const stateOf = (input: CheckInput, key: string) => checksView(input).checks.find((check) => check.key === key)?.state;

describe("checksView", () => {
  it("counts every fine check and calls the work ready", () => {
    expect(checksView(fine)).toMatchObject({ ok: 5, total: 5, headline: "ready" });
  });

  it("puts what is worth a look first, in the order of the design", () => {
    expect(checksView(fine).checks.map((check) => check.key)).toEqual(["places", "format", "declaration", "conversations", "pastes"]);
  });

  it("marks found places, pastes and deviations as worth a look, with their count, and never holds the work", () => {
    const view = checksView({ ...fine, places: 2, pastes: 1, format: 3 });
    expect(view.checks.filter((check) => check.state === "look")).toEqual([
      { key: "places", state: "look", count: 2 },
      { key: "format", state: "look", count: 3 },
      { key: "pastes", state: "look", count: 1 },
    ]);
    expect(view).toMatchObject({ ok: 2, headline: "ready" });
  });

  it("never counts a check that is still read or unreadable as fine", () => {
    for (const key of ["places", "pastes", "format", "conversations"] as const) {
      for (const read of ["loading", null] as const) {
        const view = checksView({ ...fine, [key]: read });
        expect(stateOf({ ...fine, [key]: read }, key)).toBe("unknown");
        expect(view.ok).toBe(4);
        expect(view.headline).toBe(read === "loading" ? "checking" : "unknown");
      }
    }
  });

  it("asks for the declaration before anything else", () => {
    const view = checksView({ ...fine, declaration: "missing", places: "loading" });
    expect(stateOf({ ...fine, declaration: "missing" }, "declaration")).toBe("act");
    expect(view.headline).toBe("declaration");
  });

  it("never says ready while the declaration is read or unreadable", () => {
    expect(checksView({ ...fine, declaration: "loading" }).headline).toBe("checking");
    expect(checksView({ ...fine, declaration: "unavailable" })).toMatchObject({ ok: 4, headline: "unknown" });
  });

  it("an empty work is worth a look, never fine", () => {
    expect(stateOf({ ...fine, format: "noText" }, "format")).toBe("look");
  });

  it("never says ready while the newer version waits for a choice or the device is offline", () => {
    expect(checksView({ ...fine, choosing: true }).headline).toBe("choose");
    expect(checksView({ ...fine, online: false }).headline).toBe("offline");
  });

  it("keeps the count of conversations, none included, as fine", () => {
    expect(checksView({ ...fine, conversations: 0 }).checks.find((check) => check.key === "conversations")).toEqual({ key: "conversations", state: "ok", count: 0 });
  });

  it("keeps the choice open only until a version is picked, so the headline follows \"Dalje\"", () => {
    expect(choiceOpen(true, null)).toBe(true);
    expect(choiceOpen(true, "device")).toBe(false);
    expect(choiceOpen(false, null)).toBe(false);
    expect(checksView({ ...fine, choosing: choiceOpen(true, "server") }).headline).toBe("ready");
  });
});
