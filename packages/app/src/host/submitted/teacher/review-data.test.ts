import { describe, expect, it, vi } from "vitest";
import { concludeReview, reviewData, type Note } from "./review-data";

const anchor = { nodeId: "n1" as Note["anchor"]["nodeId"], quote: "tekst", prefix: "", suffix: "", startHint: 0, endHint: 5 };
const note = (id: string, more: Partial<Note> = {}): Note => ({ id, type: "feedback", shared: false, anchor, text: "Napomena", rev: 1, ...more });
const letter = { draft: { text: "Poruka", rev: 4 }, published: { version: 1, text: "Poruka", publishedAt: "2026-12-22T10:00:00.000Z" } };
type Api = NonNullable<Parameters<typeof reviewData>[1]>;
const fake = (reply: (id: string, input: { body?: unknown }) => unknown) => vi.fn(async (id: string, input: { body?: unknown }) => reply(id, input));
const data = (api: ReturnType<typeof fake>) => reviewData({ documentId: "d1", revision: 3, submissionId: "s1" }, api as unknown as Api);

describe("what a teacher keeps about a submitted version", () => {
  it("writes every new note as a draft, so the student cannot read it yet", async () => {
    const api = fake((_, { body }) => ({ ok: true, status: 201, body: { ...(body as object), id: "b1", rev: 1 } }));
    for (const type of ["personal", "feedback"] as const) {
      expect(await data(api).addNote(type, anchor, "Napomena")).toEqual({ ok: true, value: note("b1", { type }) });
    }
    expect(api.mock.calls.map(([, input]) => (input.body as { kind: string; state: string }))).toEqual([
      expect.objectContaining({ kind: "personal", state: "draft" }), expect.objectContaining({ kind: "sugg", state: "draft" })]);
  });

  it("refuses a missing submission and never retries a conflict on an unguarded route", async () => {
    const api = fake(() => ({ok:false,status:409}));
    const missing = reviewData({documentId:"d1",revision:3},api as unknown as Api);
    expect(await missing.saveLetter("Nacrt",4)).toEqual({ok:false,fault:"conflict"});
    expect(await missing.publishLetter(4)).toEqual({ok:false,fault:"conflict"});
    expect(api).not.toHaveBeenCalled();
    expect(await data(api).saveLetter("Nacrt",4)).toEqual({ok:false,fault:"conflict"});
    expect(await data(api).publishLetter(4)).toEqual({ok:false,fault:"conflict"});
    expect(api.mock.calls.map(([id])=>id)).toEqual(["teacher.work-conclusion-draft.put","teacher.work-conclusion-packages.post"]);
  });

  it("takes a changed note back to a draft", async () => {
    const api = fake(() => ({ ok: true, status: 200, body: { id: "b1", kind: "sugg", state: "draft", anchor, text: "Novo", rev: 3 } }));
    await data(api).changeNote(note("b1", { shared: true, rev: 2 }), { type: "feedback", text: "Novo" });
    expect(api.mock.calls[0]![1].body).toEqual({ rev: 2, state: "draft", text: "Novo" });
  });

  it("publishes for the submission the teacher has open and clears an empty letter", async () => {
    const api = fake(() => ({ ok: true, status: 200, body: letter }));
    await data(api).saveLetter("  \n", 4);
    await data(api).publishLetter(4);
    expect(api.mock.calls.map(([, input]) => input.body)).toEqual([
      { text: null, rev: 4, expectedSubmissionId: "s1" }, { rev: 4, expectedSubmissionId: "s1" }]);
  });

  it.each([[401, "signedOut"], [409, "conflict"], [422, "invalid"], [503, "unavailable"]] as const)("names a %i as %s", async (status, fault) => {
    expect(await data(fake(() => ({ ok: false, status }))).letter()).toEqual({ ok: false, fault });
  });

  it("answers a lost connection instead of throwing", async () => {
    expect(await data(fake(() => { throw new TypeError("offline"); })).notes()).toEqual({ ok: false, fault: "unavailable" });
  });
});

describe("concluding the review", () => {
  it("shares nothing when the letter was refused", async () => {
    const shareNote = vi.fn();
    expect(await concludeReview({ publishLetter: async () => ({ ok: false, fault: "conflict" }), shareNote }, 4, [note("a")])).toEqual({ ok: false, fault: "conflict" });
    expect(shareNote).not.toHaveBeenCalled();
  });

  it("never shares a private note and returns the ones left behind", async () => {
    const shareNote = vi.fn(async (n: Note) => (n.id === "b" ? { ok: false as const, fault: "unavailable" as const } : { ok: true as const, value: { ...n, shared: true } }));
    const done = await concludeReview({ publishLetter: async () => ({ ok: true, value: letter }), shareNote }, 4, [note("p", { type: "personal" }), note("a"), note("b"), note("c", { shared: true })]);
    expect(shareNote.mock.calls.map(([n]) => n.id)).toEqual(["a", "b"]);
    expect(done).toEqual({ ok: true, value: { letter, notes: [note("p", { type: "personal" }), note("a", { shared: true }), note("b"), note("c", { shared: true })], left: [note("b")] } });
  });
});
