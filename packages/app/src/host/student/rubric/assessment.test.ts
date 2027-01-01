import { describe, expect, it, vi } from "vitest";

import { createApi } from "@/client/api";
import { exerciseRubricDefaultsEn } from "../../../i18n/messages.en";
import { readPublishedAssessment } from "./assessment";

// NF-N-OBRAZ-STUD-WEB: the read of the published assessment. Invented texts only.
const D = "dokument-izmisljenog-rada-1";
const defaults = exerciseRubricDefaultsEn;
const LV = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "Jasno." }, { label: "Odlično", descriptor: "Vrlo jasno." }];
const pub = (o: Record<string, unknown> = {}) => ({
  id: "p1", rubricVersion: 2, selectedLevels: [{ criterionId: "t", level: 1 }, { criterionId: "a", level: 2 }], feedback: "Dobar rad.",
  replaces: null, publishedAt: "2026-12-10T10:00:00.000Z",
  criteria: [{ id: "t", title: "Tema", levels: LV }, { id: "a", title: "Argument", levels: LV }], ...o,
});
const answer = (body: unknown) => vi.fn().mockResolvedValue({ ok: true, status: 200, body: { publication: body } });
const read = (call: unknown) => readPublishedAssessment(call as never, D, defaults);

describe("readPublishedAssessment", () => {
  it("asks for the work's document and lists the published levels alphabetically by criterion", async () => {
    const call = answer(pub());
    const r = await read(call);
    expect(call).toHaveBeenCalledWith("student.assessment-publication.get", { params: { documentId: D }, query: undefined, body: undefined });
    expect(r).toMatchObject({ kind: "ready", corrected: false, feedback: "Dobar rad." });
    if (r.kind === "ready") expect(r.selections.map((s) => [s.title, s.level, s.label])).toEqual([["Argument", 2, "Odlično"], ["Tema", 1, "Dobro"]]);
  });
  it("no publication is its own state, never a level", async () => {
    expect(await read(answer(null))).toEqual({ kind: "empty" });
  });
  it("a replacing publication is a correction", async () => {
    expect(await read(answer(pub({ replaces: "p0" })))).toMatchObject({ kind: "ready", corrected: true });
  });
  it("version 0 reads the built-in criteria, a listed criterion of version 0 is refused", async () => {
    const r = await read(answer(pub({ rubricVersion: 0, criteria: null, selectedLevels: [{ criterionId: Object.keys(defaults.names)[0], level: 0 }] })));
    expect(r.kind).toBe("ready");
    expect((await read(answer(pub({ rubricVersion: 0 })))).kind).toBe("unavailable");
  });
  it.each([
    ["an unknown criterion", pub({ selectedLevels: [{ criterionId: "zz", level: 0 }] })],
    ["a repeated criterion", pub({ selectedLevels: [{ criterionId: "t", level: 0 }, { criterionId: "t", level: 1 }] })],
    ["a level outside 0..2", pub({ selectedLevels: [{ criterionId: "t", level: 3 }] })],
    ["nothing published at all", pub({ selectedLevels: [], feedback: null })],
    ["a bad date", pub({ publishedAt: "nije-datum" })],
    ["no criteria for a numbered version", pub({ criteria: null })],
  ])("%s is unavailable, not an empty or invented level", async (_n, body) => {
    expect((await read(answer(body))).kind).toBe("unavailable");
  });
  it("OC-133, OC-8: texts for criteria are read alphabetically, empty ones are left out and alone they are a publication", async () => {
    const got = await read(answer(pub({
      selectedLevels: [], feedback: null,
      criterionExplanations: [{ criterionId: "t", explanation: " Nema poglavlja. ", notApplicable: true }],
    })));
    expect(got).toMatchObject({ kind: "ready", selections: [], notes: [{ id: "t", explanation: "Nema poglavlja.", notApplicable: true }] });
    const blank = await read(answer(pub({ criterionExplanations: [{ criterionId: "t", explanation: "  ", notApplicable: false }] })));
    expect(blank).toMatchObject({ kind: "ready", notes: [] });
    const unknown = await read(answer(pub({ criterionExplanations: [{ criterionId: "nema", explanation: "x", notApplicable: false }] })));
    expect(unknown.kind).toBe("unavailable");
  });
  it("feedback alone is a publication", async () => {
    expect(await read(answer(pub({ selectedLevels: [], feedback: "Samo riječ." })))).toMatchObject({ kind: "ready", selections: [], feedback: "Samo riječ." });
  });
  it.each([
    [{ ok: false, status: 401, code: "unauthorized" }, "signedOut"],
    [{ ok: false, status: 404, code: "not_found" }, "notFound"],
    [{ ok: false, status: 503, code: "unavailable" }, "unavailable"],
  ])("refusal %j reads as %s", async (refusal, kind) => {
    expect((await read(vi.fn().mockResolvedValue(refusal))).kind).toBe(kind);
  });
  it("a thrown call is unavailable", async () => {
    expect((await read(vi.fn().mockRejectedValue(new Error("x")))).kind).toBe("unavailable");
  });
});

describe("OC-8: the criterion explanations of a newer server", () => {
  const ID = "3f0c8a52-6a0e-4f4a-9d5a-1c2b3d4e5f60";
  const body = { publication: { ...pub({ id: ID }), criterionExplanations: [{ criterionId: "t", explanation: "Ogledno obrazloženje.", notApplicable: false }] } };
  const through = (publication: unknown) => readPublishedAssessment(createApi({ baseUrl: "http://x", fetchImpl: async () => new Response(JSON.stringify(publication), { status: 200, headers: { "content-type": "application/json" } }) }), D, defaults);

  it("is accepted by the shared client and changes nothing on the screen", async () => {
    expect(await through(body)).toMatchObject({ kind: "ready", feedback: "Dobar rad." });
  });
  it("still reads an answer without the field", async () => {
    expect(await through({ publication: pub({ id: ID }) })).toMatchObject({ kind: "ready" });
  });
});
