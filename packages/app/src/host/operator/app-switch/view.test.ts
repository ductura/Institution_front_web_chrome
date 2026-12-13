import { describe, expect, it } from "vitest";

import { appSwitchMessages as t } from "./messages.hr";
import type { SwitchChange } from "./read";
import { changeRows, checkDraft, MESSAGE_MAX, opposite, REASON_MAX, when } from "./view";

describe("OPER-PREKIDAC: the dialog's fields before anything is sent", () => {
  it("requires a reason: empty and blank are refused", () => {
    expect(checkDraft("stopped", { reason: "", message: "" })).toEqual({ kind: "invalid", reason: t.invalid.reasonMissing });
    expect(checkDraft("running", { reason: " \n\t ", message: "" })).toEqual({ kind: "invalid", reason: t.invalid.reasonMissing });
  });

  it("trims, keeps edge characters verbatim and sends no empty message", () => {
    expect(checkDraft("stopped", { reason: "  Kvar {baze} \\ ~ and  ", message: "   " })).toEqual({
      kind: "ok", request: { state: "stopped", reason: "Kvar {baze} \\ ~ and", message: null },
    });
    expect(checkDraft("stopped", { reason: "R", message: " Vraćamo se u 18:00. " })).toEqual({
      kind: "ok", request: { state: "stopped", reason: "R", message: "Vraćamo se u 18:00." },
    });
  });

  it("keeps the message only when stopping", () => {
    expect(checkDraft("running", { reason: "Gotovo.", message: "Ostatak" })).toEqual({ kind: "ok", request: { state: "running", reason: "Gotovo.", message: null } });
  });

  it("takes the longest the contract allows and refuses one character more, never cutting", () => {
    const reason = "č".repeat(REASON_MAX);
    const message = "ž".repeat(MESSAGE_MAX);
    expect(checkDraft("stopped", { reason, message })).toEqual({ kind: "ok", request: { state: "stopped", reason, message } });
    expect(checkDraft("stopped", { reason: `${reason}x`, message: `${message}x` })).toEqual({
      kind: "invalid", reason: t.invalid.reasonTooLong, message: t.invalid.messageTooLong,
    });
  });
});

describe("OPER-PREKIDAC: what the page shows", () => {
  it("asks for the other state", () => {
    expect(opposite("running")).toBe("stopped");
    expect(opposite("stopped")).toBe("running");
  });

  it("says when in Zagreb, and never for a switch not changed", () => {
    expect(when(null)).toBe(t.never);
    expect(when("2026-12-10T16:30:00.000Z")).toContain("17:30");
  });

  it("lists the changes newest first, a missing message in words", () => {
    const change = (changeId: number, state: "running" | "stopped", message: string | null): SwitchChange => ({
      changeId, state, message, reason: `Razlog ${changeId}`, changedAt: "2026-12-10T16:30:00.000Z",
      actorId: "0a000000-0000-4000-8000-000000000071", actorInstitutionId: "0a000000-0000-4000-8000-000000000001",
    });
    const rows = changeRows([change(1, "stopped", "Poruka"), change(3, "stopped", null), change(2, "running", null)]);
    expect(rows.map((row) => row.id)).toEqual(["3", "2", "1"]);
    expect(rows[0]).toMatchObject({ state: t.states.stopped, message: t.noMessage, reason: "Razlog 3" });
    expect(rows[1]?.state).toBe(t.states.running);
  });
});
