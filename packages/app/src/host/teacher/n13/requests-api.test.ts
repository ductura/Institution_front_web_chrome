import { describe, expect, it } from "vitest";

import type { DeadlineRequest } from "../../../../../../src/client/deadline-requests";
import { n13Messages as t } from "./messages.hr";
import { changesLists, decisionNote, kindText, openRequests } from "./requests-api";

const REQ: DeadlineRequest = {
  id: "r-1", studentId: "s-1", kind: "extension", proposedAt: "2026-12-27T22:59:00.000Z", reason: "Ogledni razlog.", state: "pending", reasonId: null,
  response: null, decidedBy: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null, recordId: null,
};

describe("openRequests", () => {
  it("keeps only pending requests, in the server's order, never reordered by student or count", () => {
    const list = [{ ...REQ, id: "r-3", studentId: "s-9" }, { ...REQ, id: "r-2", state: "approved" as const }, { ...REQ, id: "r-1" }, { ...REQ, id: "r-4", studentId: "s-9" }];
    expect(openRequests(list).map((r) => r.id)).toEqual(["r-3", "r-1", "r-4"]);
  });
});

describe("decisionNote", () => {
  it("says approved / declined only from the server's answer", () => {
    expect(decisionNote({ kind: "odluceno", request: { ...REQ, state: "approved" } })).toEqual({ tone: "status", bold: t.requests.approved, rest: t.requests.approvedRest });
    expect(decisionNote({ kind: "odluceno", request: { ...REQ, kind: "late_exception", state: "approved" } })?.rest).toBe(t.requests.approvedLateRest);
    expect(decisionNote({ kind: "odluceno", request: { ...REQ, state: "declined" } })?.bold).toBe(t.requests.declined);
  });
  it("keeps the request open and says so on a refusal (422), says a decided one (409) and an unknown outcome", () => {
    expect(decisionNote({ kind: "greska", code: "invalid" })).toEqual({ tone: "alert", bold: t.requests.refused, rest: t.requests.refusedRest });
    expect(decisionNote({ kind: "greska", code: "already_decided" })?.bold).toBe(t.requests.alreadyDecided);
    expect(decisionNote({ kind: "greska", code: "not_found" })?.bold).toBe(t.requests.notFound);
    expect(decisionNote({ kind: "nepoznato" })?.bold).toBe(t.requests.unknown);
    expect(decisionNote({ kind: "session-expired" })).toBeNull();
  });
  it("reads the lists again only when they changed or may have", () => {
    expect(changesLists({ kind: "odluceno", request: REQ })).toBe(true);
    expect(changesLists({ kind: "greska", code: "already_decided" })).toBe(true);
    expect(changesLists({ kind: "greska", code: "invalid" })).toBe(false);
    expect(changesLists({ kind: "nepoznato" })).toBe(false);
  });
  it("names the kind in words", () => {
    expect(kindText(REQ)).toBe(t.requests.kindExtension);
    expect(kindText({ kind: "late_exception" })).toBe(t.requests.kindLate);
  });
});
