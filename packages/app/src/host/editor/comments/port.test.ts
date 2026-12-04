// PIL-K-KOMENTARI-EDITOR: the real port over src/client/comments.ts, against an in-memory
// collaboration.comments.post (/api/v1/comments/<action>). Invented texts and ids only.
import { describe, expect, it } from "vitest";

import { commentsPort, roundOfRevision } from "./port";
import { fakeRoute } from "./fake-route.test";

const T1 = "aaaaaaaa-0000-4000-8000-000000000001";
const T2 = "aaaaaaaa-0000-4000-8000-000000000002";

describe("commentsPort over src/client/comments", () => {
  it("reads the threads as comments with their replies", async () => {
    const route = fakeRoute();
    const read = await commentsPort({ options: route.options, locate: () => ({ from: 3, to: 9 }) }).read("doc-demo-1");
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.comments.map((c) => [c.id, c.role, c.text, c.resolved, c.replies.map((r) => r.text)])).toEqual([
      [T1, "teacher", "Tvrdnja traži izvor.", false, ["Dodat ću izvor."]],
      [T2, "teacher", "Jasan uvod.", true, []],
    ]);
    expect(read.comments[0]!.place).toEqual({ from: 3, to: 9, quote: "kućno kompostiranje", lost: false });
    expect(read.comments[1]!.place.lost).toBe(true);
    // T2 has no anchor: it is a general comment, not a comment whose passage was deleted.
    expect(read.comments.map((c) => c.general)).toEqual([false, true]);
    expect(route.calls).toEqual([{ action: "list", body: { documentId: "doc-demo-1" } }]);
  });

  it("D43: a card gets the kind the route names, and null where it names none", async () => {
    const read = await commentsPort({ options: fakeRoute().options }).read("doc-demo-1");
    if (read.kind !== "ready") throw new Error("not ready");
    expect(read.comments.map((c) => c.kind)).toEqual(["must", null]);
  });

  it("D53: the round of a comment counts the submissions before its revision; the open round comes from revision-due", async () => {
    // Revisions: T1 was written on 1 (before the submission at 2), T2 on 3 (after it).
    const route = fakeRoute({ versions: [{ kind: "checkpoint", revision: 1 }, { kind: "submission", revision: 2 }, { kind: "checkpoint", revision: 3 }], due: { round: 2, revisionDueAt: null, returnedAt: "2026-12-01T09:00:00.000Z" } });
    const read = await commentsPort({ options: route.options, withRounds: true }).read("doc-demo-1");
    if (read.kind !== "ready") throw new Error("not ready");
    expect(read.comments.map((c) => c.round)).toEqual([1, 2]);
    expect(read.round).toBe(2);
  });

  // Codex review of 1724e833: a reply to a comment of a later round keeps that round on the card.
  it("D53: a reply to a comment of round 2 keeps round 2", async () => {
    const route = fakeRoute({ versions: [{ kind: "checkpoint", revision: 1 }, { kind: "submission", revision: 2 }, { kind: "checkpoint", revision: 3 }], due: { round: 2, revisionDueAt: null, returnedAt: "2026-12-01T09:00:00.000Z" } });
    const port = commentsPort({ options: route.options, withRounds: true });
    await port.read("doc-demo-1");
    const answer = await port.reply("doc-demo-1", T2, "Izmišljeni odgovor.");
    if (answer.kind !== "ok") throw new Error("not ok");
    expect(answer.comment.round).toBe(2);
  });

  it("D53: with the versions or the open round unreadable, the card says round 1 and invents nothing", async () => {
    const read = await commentsPort({ options: fakeRoute().options, withRounds: true }).read("doc-demo-1");
    if (read.kind !== "ready") throw new Error("not ready");
    expect(read.comments.map((c) => c.round)).toEqual([1, 1]);
    expect(read.round).toBe(1);
  });

  it("D53: roundOfRevision knows no round without a revision or without the submissions", () => {
    expect(roundOfRevision(null, [2])).toBe(1);
    expect(roundOfRevision(5, null)).toBe(1);
    expect(roundOfRevision(2, [2, 4])).toBe(1);
    expect(roundOfRevision(5, [2, 4])).toBe(3);
  });

  it("D49: a general comment goes out with anchor null and counts once listed again", async () => {
    const route = fakeRoute();
    const answer = await commentsPort({ options: route.options }).createGeneral!("doc-demo-1", "Cjelina je dobra.");
    expect(answer.kind).toBe("ok");
    if (answer.kind === "ok") expect(answer.comment.text).toBe("Cjelina je dobra.");
    expect(route.calls.map((c) => c.action)).toEqual(["create", "list"]);
    expect(route.calls[0]!.body).toEqual({ documentId: "doc-demo-1", body: "Cjelina je dobra.", anchor: null });
  });

  it("D49: a general comment is refused or unknown as the route answers, and never sent after the session ended", async () => {
    expect((await commentsPort({ options: fakeRoute({ teacherOnly: true }).options }).createGeneral!("d", "Da.")).kind).toBe("rejected");
    expect((await commentsPort({ options: fakeRoute({ status: 401 }).options }).createGeneral!("d", "Da.")).kind).toBe("signedOut");
    const route = fakeRoute();
    expect((await commentsPort({ options: route.options, current: () => false }).createGeneral!("d", "Da.")).kind).toBe("signedOut");
    expect(route.calls).toEqual([]);
  });

  it("a reply counts only as the server lists it again", async () => {
    const route = fakeRoute();
    const answer = await commentsPort({ options: route.options }).reply("doc-demo-1", T1, "Izvor je dodan.");
    expect(answer.kind).toBe("ok");
    if (answer.kind === "ok") expect(answer.comment.replies.map((r) => r.text)).toEqual(["Dodat ću izvor.", "Izvor je dodan."]);
    expect(route.calls.map((c) => c.action)).toEqual(["reply", "list"]);
  });

  it("maps refusals, lost answers and an ended session", async () => {
    expect((await commentsPort({ options: fakeRoute({ status: 403 }).options }).reply("d", T1, "Da.")).kind).toBe("rejected");
    expect((await commentsPort({ options: fakeRoute({ status: 401 }).options }).reply("d", T1, "Da.")).kind).toBe("signedOut");
    expect((await commentsPort({ options: fakeRoute({ status: 503 }).options }).reply("d", T1, "Da.")).kind).toBe("unknown");
    const route = fakeRoute();
    const ended = commentsPort({ options: route.options, current: () => false });
    expect((await ended.reply("d", T1, "Da.")).kind).toBe("signedOut");
    expect((await ended.read("d")).kind).toBe("signedOut");
    expect(route.calls).toEqual([]);
  });

  it("operations without a student route send nothing", async () => {
    const route = fakeRoute();
    const port = commentsPort({ options: route.options });
    const place = { from: 1, to: 2, quote: "x", lost: false };
    expect((await port.sendBack("d", T1, "")).kind).toBe("rejected");
    expect((await port.addPlace("d", T1, place)).kind).toBe("rejected");
    expect((await port.confirm("d", T1)).kind).toBe("rejected");
    expect((await port.saveTemplate({ text: "x", kind: "must" })).kind).toBe("rejected");
    expect((await port.deleteTemplate("t")).kind).toBe("rejected");
    // A new comment without an anchor for the place never leaves.
    expect((await port.create("d", { text: "Pitanje.", kind: null, place, saveAsTemplate: false })).kind).toBe("rejected");
    expect(route.calls).toEqual([]);
  });
});
