// The student's notes and phases beside a part of the record. Invented text only.
import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { holdRequests, endHold, onSecondFactorAsked } from "./second-factor-signal";
import { sessionNotes, createSessionNotes, MAX_NOTE_LENGTH, nextNote, nextPhase, noteText, phaseIn, trailsIn, type NoteRow } from "./session-notes";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, eventId: string, text: string, supersedes: number | null = null): NoteRow => ({ id: id(n), eventId, text, supersedes: supersedes === null ? null : id(supersedes), at: "2026-10-14T09:00:00.000Z" });
const part = { firstIndex: 3, lastIndex: 6 };

describe("notes of a part of the record", () => {
  it("shows the standing note with the ones it replaced, newest first", () => {
    const rows = [row(1, "session-note/3", "Prva"), row(2, "session-note/3", "Druga", 1), row(3, "session-note/3", "Treća", 2)];
    const [trail, ...rest] = trailsIn(rows, "note", part);
    expect(rest).toEqual([]);
    expect([trail!.head.text, trail!.earlier.map((r) => r.text)]).toEqual(["Treća", ["Druga", "Prva"]]);
  });

  it("follows the segment, not the number of a session: wider and narrower parts find the same notes", () => {
    const rows = [row(1, "session-note/6", "Kasnija"), row(2, "session-note/3", "Ranija"), row(3, "session-note/7", "Izvan")];
    expect(trailsIn(rows, "note", part).map((t) => t.head.text)).toEqual(["Ranija", "Kasnija"]);
    expect(trailsIn(rows, "note", { firstIndex: 4, lastIndex: 6 }).map((t) => t.head.text)).toEqual(["Kasnija"]);
  });

  it("reads only its own events, and an index only in its one written form", () => {
    const rows = ["paste-sign/3", "session-note/03", "session-note/", "session-note/3x", "session-phase/3"].map((e, i) => row(i + 1, e, "Tekst"));
    expect(trailsIn(rows, "note", part)).toEqual([]);
  });

  it("ends a trail whose replaced note is missing or runs in a circle", () => {
    expect(trailsIn([row(2, "session-note/3", "B", 1)], "note", part)[0]!.earlier).toEqual([]);
    expect(trailsIn([row(1, "session-note/3", "A", 2), row(2, "session-note/3", "B", 1), row(3, "session-note/3", "C", 1)], "note", part)[0]!.earlier.map((r) => r.text)).toEqual(["A", "B"]);
  });

  it("knows a phase only from what the student chose, and none once it is taken back", () => {
    expect(phaseIn([], part)).toBeNull();
    const chosen = { ...nextPhase([], part, "revision"), id: id(1), at: "" };
    expect([chosen.eventId, chosen.supersedes, phaseIn([chosen], part)]).toEqual(["session-phase/3", null, "revision"]);
    const back = { ...nextPhase([chosen], part, null), id: id(2), at: "" };
    expect([back.supersedes, phaseIn([chosen, back], part)]).toEqual([id(1), null]);
    expect(phaseIn([row(1, "session-phase/3", "Lektura")], part)).toBeNull();
  });

  it("replaces the note that stands, also when it was bound to a later segment of the part", () => {
    expect(nextNote([row(1, "session-note/5", "Stara")], part, "Nova")).toEqual({ eventId: "session-note/5", text: "Nova", supersedes: id(1) });
    expect(nextNote([], part, "Nova")).toEqual({ eventId: "session-note/3", text: "Nova", supersedes: null });
  });

  it("gives the text as the route takes it, or null", () => {
    expect(noteText("  Uvod\r\ni pitanje \n")).toBe("Uvod\ni pitanje");
    expect(noteText("c\u030c")).toBe("č");
    expect([noteText(" \n"), noteText("a".repeat(MAX_NOTE_LENGTH + 1))]).toEqual([null, null]);
    expect(noteText("😀".repeat(MAX_NOTE_LENGTH))).not.toBeNull();
  });
});

describe("the port over the server's routes", () => {
  const port = (status: number, body: unknown) => {
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
    return { port: createSessionNotes(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })), fetchImpl };
  };
  const refusal = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: id(9) });
  const wire = (n: number, eventId: string, text: string | null) => ({ explanationId: id(n), eventId, context: text === null ? "dictated" : "other", text, supersedes: null, createdAt: "2026-10-14T09:00:00.000Z" });

  it("keeps the notes of sessions and leaves the other explanations out", async () => {
    const { port: notes } = port(200, { explanations: [wire(1, "paste-sign/a", "Uz znak"), wire(2, "session-note/0", "Uvod"), wire(3, "session-note/1", null)] });
    expect(await notes.list("ogledni-rad")).toEqual({ kind: "ok", rows: [row(2, "session-note/0", "Uvod")] });
  });

  it("sends one explanation in the student's own words", async () => {
    const { port: notes, fetchImpl } = port(201, { explanationId: id(1), createdAt: "2026-10-14T09:00:00.000Z" });
    expect(await notes.send("ogledni-rad", nextNote([], part, "Uvod"))).toEqual({ kind: "ok" });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body))).toEqual({ eventId: "session-note/3", context: "other", text: "Uvod", supersedes: null });
  });

  it.each([[401, "unauthorized", "signedOut"], [404, "not_found", "forbidden"], [409, "conflict", "changed"], [422, "invalid_input", "invalid"], [503, "unavailable", "unavailable"]])("says what a %i means", async (status, code, kind) => {
    expect(await port(status, refusal(code, status)).port.send("ogledni-rad", nextNote([], part, "Uvod"))).toEqual({ kind });
  });

  it("never takes a lost answer for a written note", async () => {
    const notes = createSessionNotes(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new TypeError("offline"); } }));
    expect([await notes.list("ogledni-rad"), await notes.send("ogledni-rad", nextNote([], part, "Uvod"))]).toEqual([{ kind: "unavailable" }, { kind: "unavailable" }]);
  });
});

it.each(["held", "refused"])("checks authority again after a second factor (%s)", async mode => {
  const request = vi.fn(async () => Response.json({ code: "forbidden", reason: "second_factor_required" }, { status: 403 }));
  vi.stubGlobal("location", { origin: "https://ductura.example.invalid" });
  vi.stubGlobal("fetch", request);
  let current = true;
  const off = onSecondFactorAsked(() => {
    holdRequests();
    current = false;
    queueMicrotask(() => endHold(true));
  });
  try {
    if (mode === "held") holdRequests();
    const pending = sessionNotes.send(id(1), nextPhase([], part, "draft"), () => current);
    if (mode === "held") {
      current = false;
      endHold(true);
    }
    expect(await pending).toEqual({ kind: "unavailable" });
    expect(current).toBe(false);
    expect(request).toHaveBeenCalledTimes(mode === "held" ? 0 : 1);
  } finally {
    off();
    endHold(false);
    vi.unstubAllGlobals();
  }
});
