// PIL-K-KOMENTARI-EDITOR: the real port over src/client/comments.ts, against an in-memory
// collaboration.comments.post (/api/v1/comments/<action>). Invented texts and ids only.
import { describe, expect, it } from "vitest";

import type { TextAnchor } from "../../../../../editor-core/src/document/collaboration/index.ts";
import { commentExcerpt } from "./model";
import { commentOf, commentsPort } from "./port";
import { ANCHOR, fakeRoute } from "./fake-route.test";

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
    expect(read.comments.map(commentExcerpt)).toEqual(["„kućno kompostiranje”", null]);
    expect(route.calls).toEqual([{ action: "list", body: { documentId: "doc-demo-1" } }]);
  });

  it("keeps a title or node quote without inventing a text range or treating it as general", () => {
    for (const place of [{ type: "title", quote: "Mlin" }, { type: "node", nodeId: ANCHOR.nodeId, quote: "Tablica 1" },
      { type: "node", nodeId: ANCHOR.nodeId, quote: "" }, { type: "node", nodeId: ANCHOR.nodeId, quote: "   " }] as const) {
      const comment = commentOf({ id: T1, number: 1, state: "open", anchor: null, place, revision: 1, comments: [] },
        { locate: () => { throw new Error("a node has no text anchor"); } });
      expect(comment.general).toBe(false);
      expect(comment.subject).toBe(place.type);
      expect(commentExcerpt(comment)).toBe(place.type === "title" ? "Komentar uz naslov rada „Mlin”"
        : place.quote.trim() ? "Komentar uz blok rada „Tablica 1”" : "Komentar uz blok rada");
      expect(comment.place).toEqual({ from: 0, to: 0, quote: place.quote, lost: true });
    }
    const invalid = commentOf({ id: T1, number: 1, state: "open", anchor: null, invalidAnchor: true, revision: 1, comments: [] }, {});
    expect(invalid.general).toBe(false);
    expect(invalid.subject).toBeUndefined();
    expect(commentExcerpt(invalid)).toBeNull();
  });

  it("does not confirm a general write from a newer node comment with the same body", async () => {
    const route = fakeRoute();
    const options = { ...route.options, fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      const answer = await route.fetchImpl(url, init);
      if (!String(url).endsWith("/list")) return answer;
      const { comments } = await answer.json() as { comments: Record<string, unknown>[] };
      const last = comments.at(-1)!;
      comments.push({ ...last, threadId: "aaaaaaaa-0000-4000-8000-000000000099", commentId: "bbbbbbbb-0000-4000-8000-000000000099",
        place: { type: "node", nodeId: ANCHOR.nodeId, quote: "" } });
      return Response.json({ comments });
    }) as typeof fetch };
    const result = await commentsPort({ options }).createGeneral!("doc-demo-1", "Jasan prikaz.");
    expect(result).toMatchObject({ kind: "ok", comment: { general: true, text: "Jasan prikaz." } });
    expect(route.calls.map((c) => c.action)).toEqual(["create", "list"]);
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
    const answer = await port.reply("doc-demo-1", T2, "Ogledni odgovor.");
    if (answer.kind !== "ok") throw new Error("not ok");
    expect(answer.comment.round).toBe(2);
  });

  it("D53: with the versions or the open round unreadable, the card says round 1 and invents nothing", async () => {
    const read = await commentsPort({ options: fakeRoute().options, withRounds: true }).read("doc-demo-1");
    if (read.kind !== "ready") throw new Error("not ready");
    expect(read.comments.map((c) => c.round)).toEqual([1, 1]);
    expect(read.round).toBe(1);
  });

  it("D53: the round is the server's own and the versions are not read for it", async () => {
    const route = fakeRoute({ versions: [{ kind: "submission", revision: 2 }, { kind: "submission", revision: 4 }] });
    const requested: string[] = [];
    const options = { ...route.options, fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      requested.push(String(url)); return route.fetchImpl(url, init);
    }) as typeof fetch };
    const read = await commentsPort({ options }).read("doc-demo-1");
    if (read.kind !== "ready") throw new Error("not ready");
    expect(read.comments.map((c) => c.round)).toEqual([1, 2]);
    expect(requested.some((u) => u.includes("versions"))).toBe(false);
  });

  it("D43: a card carries kind and, for a student's view, no confirmation until the mentor gave one", async () => {
    const read = await commentsPort({ options: fakeRoute({ resolvedMust: true }).options }).read("doc-demo-1");
    if (read.kind !== "ready") throw new Error("not ready");
    expect(read.comments[0]).toMatchObject({ kind: "must", resolved: true, confirmed: null });
  });

  it("D47: confirm and send back go to the confirmation route and come back from a fresh list", async () => {
    const route = fakeRoute({ resolvedMust: true });
    const port = commentsPort({ options: route.options });
    const confirmed = await port.confirm("doc-demo-1", T1);
    if (confirmed.kind !== "ok") throw new Error("not ok");
    expect(confirmed.comment.confirmed).toBe(true);
    expect(route.calls.map((c) => c.action)).toEqual(["confirm", "list"]);
    expect(route.calls[0]!.body).toEqual({ threadId: T1 });
    // Already confirmed: the route answers 409, which is a refusal and not a success.
    expect((await port.confirm("doc-demo-1", T1)).kind).toBe("rejected");

    const again = fakeRoute({ resolvedMust: true });
    const back = await commentsPort({ options: again.options }).sendBack("doc-demo-1", T1, "Dodajte stranicu.");
    if (back.kind !== "ok") throw new Error("not ok");
    expect(back.comment).toMatchObject({ resolved: false, confirmed: null });
    expect(again.calls[0]).toEqual({ action: "send-back", body: { threadId: T1, note: "Dodajte stranicu." } });
    const bare = fakeRoute({ resolvedMust: true });
    await commentsPort({ options: bare.options }).sendBack("doc-demo-1", T1, "  ");
    expect(bare.calls[0]!.body).toEqual({ threadId: T1 });
  });

  it("D47: a student is refused, an unresolved thread conflicts, an ended session sends nothing", async () => {
    expect((await commentsPort({ options: fakeRoute({ teacherOnly: true, resolvedMust: true }).options }).confirm("d", T1)).kind).toBe("rejected");
    expect((await commentsPort({ options: fakeRoute().options }).confirm("d", T1)).kind).toBe("rejected");
    expect((await commentsPort({ options: fakeRoute({ status: 401 }).options }).confirm("d", T1)).kind).toBe("signedOut");
    const route = fakeRoute({ resolvedMust: true });
    expect((await commentsPort({ options: route.options, current: () => false }).sendBack("d", T1, "x")).kind).toBe("signedOut");
    expect(route.calls).toEqual([]);
  });

  it("D56: an added place goes out as an anchor and returns in also, located again", async () => {
    const route = fakeRoute();
    const second = { ...ANCHOR, quote: "drugo mjesto", startHint: 40, endHint: 52 };
    const place = { from: 40, to: 52, quote: "drugo mjesto", lost: false };
    const port = commentsPort({ options: route.options, locate: (a) => ({ from: a.startHint, to: a.endHint }), anchorFor: () => second as unknown as TextAnchor });
    const answer = await port.addPlace("doc-demo-1", T1, place);
    if (answer.kind !== "ok") throw new Error("not ok");
    expect(route.calls[0]).toEqual({ action: "comment-places", body: { anchor: second, documentId: "doc-demo-1", threadId: T1 } });
    expect(answer.comment.also).toEqual([place]);
    // The same place again is a duplicate: 409, refused.
    expect((await port.addPlace("doc-demo-1", T1, place)).kind).toBe("rejected");
    // A thread without a place (general) conflicts too; no anchor for the place sends nothing.
    expect((await port.addPlace("doc-demo-1", T2, place)).kind).toBe("rejected");
    const none = fakeRoute();
    expect((await commentsPort({ options: none.options }).addPlace("d", T1, place)).kind).toBe("rejected");
    expect(none.calls).toEqual([]);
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
    // OC-40: 422 on resolving asks for a change or an explanation; an older server says 403, and reopening never asks.
    const saying = (status: number) => commentsPort({ options: fakeRoute({ status }).options });
    expect((await saying(422).setResolved("d", T1, true)).kind).toBe("unexplained");
    expect((await saying(403).setResolved("d", T1, true)).kind).toBe("rejected");
    expect((await saying(409).setResolved("d", T1, true)).kind).toBe("rejected");
    expect((await saying(422).setResolved("d", T1, false)).kind).toBe("rejected");
    const route = fakeRoute();
    const ended = commentsPort({ options: route.options, current: () => false });
    expect((await ended.reply("d", T1, "Da.")).kind).toBe("signedOut");
    expect((await ended.read("d")).kind).toBe("signedOut");
    expect(route.calls).toEqual([]);
  });

  it("operations without a route send nothing", async () => {
    const route = fakeRoute();
    const port = commentsPort({ options: route.options });
    const place = { from: 1, to: 2, quote: "x", lost: false };
    // A place without an anchor never leaves (no anchorFor here).
    expect((await port.addPlace("d", T1, place)).kind).toBe("rejected");
    expect((await port.saveTemplate({ text: "x", kind: "must" })).kind).toBe("rejected");
    expect((await port.deleteTemplate("t")).kind).toBe("rejected");
    // A new comment without an anchor for the place never leaves.
    expect((await port.create("d", { text: "Pitanje.", kind: null, place, saveAsTemplate: false })).kind).toBe("rejected");
    expect(route.calls).toEqual([]);
  });
});
