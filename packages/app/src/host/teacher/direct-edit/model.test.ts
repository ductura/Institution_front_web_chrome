import { describe, expect, it } from "vitest";

import { changeDirectEdit, directEditBadge, type DirectEditPort } from "../../student/direct-edit-setting/model";
import { ANCHOR, edit, fakeTeacherEditPort, sentEdit } from "./fake-port";
import {
  accessAfter, accessFrom, checkSent, DECIDED_SHOWN, editError, editMessage, editRows, segmentMark, sendable, submitTeacherEdit,
  type EditAccess, type TeacherEditPort,
} from "./model";
import { directEditMessages as text } from "./messages.hr";

const ID = "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a60";
const OPEN: EditAccess = { kind: "open" };
const cut = async () => { throw new Error("mreža"); };

describe("direct edits: enable, edit, revoke (WEB-1703)", () => {
  it("locks while off, opens when the student allows, and a revocation locks the teacher at once", async () => {
    const port = fakeTeacherEditPort(false);
    expect(accessFrom(await port.read(ID))).toEqual({ kind: "locked", reason: "off" });
    expect(await submitTeacherEdit(port, ID, { kind: "locked", reason: "off" }, edit("Tekst"))).toEqual({ kind: "rejected" });
    expect(port.submits).toEqual([]);

    expect((await changeDirectEdit(port, ID, true)).kind).toBe("recorded");
    const open = accessFrom(await port.read(ID));
    expect(open).toEqual(OPEN);
    expect(await submitTeacherEdit(port, ID, open, edit("Ogledna izmjena"))).toEqual({ kind: "sent", id: "s1", access: OPEN });

    // The student revokes while the teacher's field is still open on screen.
    expect((await changeDirectEdit(port, ID, false)).kind).toBe("recorded");
    const refused = await submitTeacherEdit(port, ID, open, edit("Zakašnjela izmjena"));
    expect(refused).toEqual({ kind: "revoked" });
    expect(accessAfter(open, refused)).toEqual({ kind: "locked", reason: "revoked" });
    expect(port.submits).toEqual([edit("Ogledna izmjena")]);
  });

  it("shows the same mark to both roles", () => {
    expect(directEditBadge(true)).not.toBe(directEditBadge(false));
    expect(directEditBadge(true)).toBe("Izravne izmjene nastavnika dopuštene");
  });

  it("marks only the teacher's text", () => {
    expect(segmentMark({ author: "teacher", text: "x" })).toBe("Nastavnikov tekst");
    expect(segmentMark({ author: "student", text: "x" })).toBeNull();
  });

  it("locks on every doubt", async () => {
    expect(accessFrom({ kind: "unavailable" })).toEqual({ kind: "locked", reason: "unavailable" });
    expect(accessFrom({ kind: "signedOut" })).toEqual({ kind: "locked", reason: "signedOut" });
    const port = fakeTeacherEditPort(true);
    // The answer says "sent", but the list holds another text under that id, or nothing at all.
    const lying: TeacherEditPort = { ...port, submitEdit: async () => { port.rows.push(sentEdit("s1", "drugi tekst")); return { kind: "sent", id: "s1" }; } };
    expect(await submitTeacherEdit(lying, ID, OPEN, edit("moj tekst"))).toEqual({ kind: "unknown", before: [] });
    const empty: TeacherEditPort = { ...fakeTeacherEditPort(true), submitEdit: async () => ({ kind: "sent", id: "s1" }) };
    expect(await submitTeacherEdit(empty, ID, OPEN, edit("moj tekst"))).toEqual({ kind: "unknown", before: [] });
    const broken: TeacherEditPort = { ...fakeTeacherEditPort(true), submitEdit: cut };
    expect(await submitTeacherEdit(broken, ID, OPEN, edit("tekst"))).toEqual({ kind: "unknown", before: [] });
  });

  it("does not call a change recorded when the answer names the other state", async () => {
    const port: DirectEditPort = {
      read: async () => ({ kind: "unavailable" }),
      write: async () => ({ kind: "recorded", state: { enabled: false, changedAt: null } }),
    };
    expect(await changeDirectEdit(port, ID, true)).toEqual({ kind: "unknown" });
  });
});

describe("one edit is sent once (ARH-E6)", () => {
  it("sends nothing when the setting or the list cannot be read", async () => {
    const base = fakeTeacherEditPort(true);
    const unread: Partial<TeacherEditPort>[] = [{ read: cut }, { list: cut }, { read: async () => ({ kind: "unavailable" }) }, { list: async () => ({ kind: "unavailable" }) }];
    for (const over of unread) expect(await submitTeacherEdit({ ...base, ...over }, ID, OPEN, edit("novo"))).toEqual({ kind: "unread" });
    expect(await submitTeacherEdit({ ...base, list: async () => ({ kind: "signedOut" }) }, ID, OPEN, edit("novo"))).toEqual({ kind: "signedOut" });
    expect(base.submits).toEqual([]);
  });

  it("finds an edit that arrived although the connection was cut, without a second send", async () => {
    const port = fakeTeacherEditPort(true);
    const send = port.submitEdit;
    port.submitEdit = async (id, next) => { await send(id, next); throw new Error("mreža"); };
    expect(await submitTeacherEdit(port, ID, OPEN, edit("novo"))).toEqual({ kind: "sent", id: "s1", access: OPEN });
    expect(port.submits).toHaveLength(1);
  });

  it("does not repeat an edit that arrived late, even when it was applied in the meantime", async () => {
    const port = fakeTeacherEditPort(true, [sentEdit("old", "novo", { state: "rejected" })]);
    const lost = await submitTeacherEdit({ ...port, submitEdit: cut }, ID, OPEN, edit("novo"));
    expect(lost).toEqual({ kind: "unknown", before: ["old"] });
    expect(await checkSent(port, ID, edit("novo"), ["old"])).toBe("absent");
    port.rows.push(sentEdit("late", "novo", { state: "accepted" }));
    expect(await checkSent(port, ID, edit("novo"), ["old"])).toBe("sent");
    expect(await submitTeacherEdit(port, ID, OPEN, edit("novo"), ["old"])).toEqual({ kind: "already" });
    expect(port.submits).toEqual([]);
  });

  it("keeps the first list of known edits when the second send is lost too", async () => {
    const port = fakeTeacherEditPort(true, [sentEdit("a", "drugo")]);
    expect(await submitTeacherEdit({ ...port, submitEdit: cut }, ID, OPEN, edit("novo"), [])).toEqual({ kind: "unknown", before: [] });
  });

  it("does not send an edit that already waits, and does not mistake another teacher's for it", async () => {
    const own = fakeTeacherEditPort(true, [sentEdit("a", "novo")]);
    expect(await submitTeacherEdit(own, ID, OPEN, edit("novo"))).toEqual({ kind: "already" });
    expect(own.submits).toEqual([]);
    const other = fakeTeacherEditPort(true, [sentEdit("a", "novo", { own: false })]);
    expect((await submitTeacherEdit(other, ID, OPEN, edit("novo"))).kind).toBe("sent");
  });

  it("a check that cannot read the list stays unknown", async () => {
    expect(await checkSent({ ...fakeTeacherEditPort(true), list: cut }, ID, edit("novo"), [])).toBe("unknown");
  });

  it("says so when the student switches direct edits off right after the send", async () => {
    const port = fakeTeacherEditPort(true);
    const send = port.submitEdit;
    port.submitEdit = async (id, next) => { const answer = await send(id, next); await port.write(id, false); return answer; };
    const result = await submitTeacherEdit(port, ID, OPEN, edit("novo"));
    expect(result).toEqual({ kind: "sent", id: "s1", access: { kind: "locked", reason: "off" } });
    expect(editMessage(result)).toBe(text.sentRevoked);
  });

  it("a lost relation locks the field; a stale quote does not", () => {
    expect(accessAfter(OPEN, { kind: "noAccess" })).toEqual({ kind: "locked", reason: "noAccess" });
    expect(accessAfter(OPEN, { kind: "stale" })).toEqual(OPEN);
    expect(accessAfter(OPEN, { kind: "unknown", before: [] })).toEqual(OPEN);
  });
});

describe("what can be sent (ARH-E6)", () => {
  it("allows an empty text and normalises to NFC", () => {
    expect(sendable(edit(""))).toEqual(edit(""));
    expect(sendable(edit("c\u030C"))?.text).toBe("\u010D");
  });
  it("refuses what the server would refuse", () => {
    expect(sendable(edit(ANCHOR.quote))).toBeNull();
    expect(sendable(edit("novo", { ...ANCHOR, endHint: 40 }))).toBeNull();
    expect(editError(edit("dva\nreda"))).toBe(text.oneParagraph);
    expect(editError(edit("znak\u202E"))).toBe(text.badCharacters);
    expect(editError(edit("\u{1F600}".repeat(2000)))).toBeNull();
    expect(editError(edit("a".repeat(2001)))).toBe(text.tooLong);
    for (const bad of ["dva\nreda", "znak\u202E", "a".repeat(2001)]) expect(sendable(edit(bad))).toBeNull();
  });
});

describe("states of the sent edits (ARH-E6)", () => {
  const state = (over: Parameters<typeof sentEdit>[2], access: EditAccess, located?: boolean) =>
    editRows([sentEdit("a", "novo", over)], access, located === undefined ? undefined : () => located)[0]?.state;

  it("names each state", () => {
    expect(state({}, OPEN)).toBe("Poslano, čeka primjenu");
    expect(state({}, { kind: "locked", reason: "off" })).toBe("Poslano, čeka odluku studenta");
    expect(state({}, { kind: "locked", reason: "revoked" })).toBe("Poslano, čeka odluku studenta");
    expect(state({}, { kind: "locked", reason: "unavailable" })).toBe("Poslano");
    expect(state({ state: "accepted" }, OPEN, false)).toBe("Primijenjeno");
    expect(state({ state: "rejected" }, OPEN, false)).toBe("Odbijeno");
    expect(state({}, OPEN, true)).toBe("Poslano, čeka primjenu");
    expect(state({}, OPEN, false)).toBe("Zastarjelo");
  });

  it("lists only the teacher's own edits, newest first, all waiting and the last decided", () => {
    const decided = Array.from({ length: DECIDED_SHOWN + 2 }, (_, i) => sentEdit(`d${i}`, "x", { state: "accepted" }));
    const rows = editRows([sentEdit("first", "x"), ...decided, sentEdit("other", "x", { own: false })], OPEN);
    expect(rows.map((row) => row.id)).toEqual(["d6", "d5", "d4", "d3", "d2", "first"]);
  });
});
