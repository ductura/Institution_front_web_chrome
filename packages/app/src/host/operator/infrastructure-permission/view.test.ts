import { describe, expect, it } from "vitest";

import { bodyOf } from "../app-switch/fixtures";
import { infrastructurePermissionMessages as t } from "./messages.hr";
import type { PermissionData } from "./read";
import { answerText, checkUserId, eventRows, grantRows } from "./view";

const LIST = () => bodyOf("ops.infrastructure-permissions.get", "list") as PermissionData;
const USER = "00000000-0000-4000-8000-00000000c0e1";

describe("OPER-INFRA-DODJELA: the page's view", () => {
  it("takes a trimmed UUID in any case and refuses anything else before the server is asked", () => {
    expect(checkUserId(`  ${USER.toUpperCase()} `)).toBe(USER);
    for (const bad of ["", "   ", "c0e1", `${USER}0`, `{${USER}}`, USER.replaceAll("-", ""), "zzzzzzzz-0000-4000-8000-00000000c0e1", `${USER} ${USER}`]) {
      expect(checkUserId(bad), bad).toBeNull();
    }
  });

  it("keeps the server's order and says in words whether a grant acts", () => {
    const data = LIST();
    const rows = grantRows(data.grants);
    expect(rows.map((row) => row.id)).toEqual(data.grants.map((grant) => grant.permissionId));
    for (const [i, grant] of data.grants.entries()) expect(rows[i]!.state).toBe(grant.inForce ? t.inForce.yes : t.inForce.no);
    expect(grantRows([{ ...data.grants[0]!, inForce: false }])[0]!.state).toBe(t.inForce.no);
    const events = eventRows(data.events);
    expect(events.map((row) => row.id)).toEqual(data.events.map((event) => event.eventId));
    expect(events.map((row) => row.event)).toEqual(data.events.map((event) => t.events[event.action]));
  });

  it("writes times in Zagreb", () => {
    const [row] = grantRows([{ ...LIST().grants[0]!, grantedAt: "2026-12-10T23:30:00.000Z" }]);
    expect(row!.grantedAt).toContain("11.");
  });

  it("says done only for a confirmed change, and \"nothing changed\" when the server says it was already so", () => {
    expect(answerText({ kind: "confirmed", change: "grant", userId: USER, changed: true })).toEqual({ tone: "done", text: t.saved.granted.replace("{user}", USER) });
    expect(answerText({ kind: "confirmed", change: "grant", userId: USER, changed: false })).toEqual({ tone: "done", text: t.saved.alreadyGranted.replace("{user}", USER) });
    expect(answerText({ kind: "confirmed", change: "revoke", userId: USER, changed: true })).toEqual({ tone: "done", text: t.saved.revoked.replace("{user}", USER) });
    expect(answerText({ kind: "confirmed", change: "revoke", userId: USER, changed: false })).toEqual({ tone: "done", text: t.saved.noneInForce.replace("{user}", USER) });
    expect(answerText({ kind: "refused", reason: "notEligible" })).toEqual({ tone: "error", text: t.refused.notEligible });
    expect(answerText({ kind: "unconfirmed" })).toEqual({ tone: "error", text: t.unconfirmed });
  });
});
