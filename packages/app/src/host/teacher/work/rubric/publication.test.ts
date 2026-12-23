// NF-N-OBRAZ-WEB: model and port of the publication of one work. Invented data only.
import { describe, expect, it, vi } from "vitest";

import { assessmentPublicationHr } from "./messages.hr";
import type { Call } from "./port";
import { inputOf, previewRows, publishedDate, shownLevels, studentText, STUDENT_TEXT_MAX } from "./publication-model";
import { publishAssessment } from "./publication-port";
import type { Mark } from "./rubric-marks-model";

const L = (label: string) => ({ label, descriptor: "" });
const RUBRIC = [
  { id: "k2", title: "Stil", levels: [L("Početna"), L("Dobra"), L("Izvrsna")] as const },
  { id: "k1", title: "Argument", levels: [L("Početna"), L("Dobra"), L("Izvrsna")] as const },
] as never;
const MARKS: Mark[] = [
  { criterionId: "k2", level: 2, note: "PRIVATNO-1" },
  { criterionId: "k1", level: 0, note: "PRIVATNO-2" },
  { criterionId: "k3", level: null, note: null },
];

describe("publication model", () => {
  it("shows only ticked, marked levels and never a private note", () => {
    const input = inputOf(3, MARKS, new Set(["k2", "k3"]), "  Dobar rad.  ")!;
    expect(input).toEqual({ rubricVersion: 3, selectedLevels: [{ criterionId: "k2", level: 2 }], feedback: "Dobar rad." });
    expect(JSON.stringify(input)).not.toContain("PRIVATNO");
  });
  it("nothing ticked and no text is nothing to publish; text alone is enough", () => {
    expect(inputOf(1, MARKS, new Set(), "   ")).toBeNull();
    expect(inputOf(1, MARKS, new Set(), "Samo tekst")).toEqual({ rubricVersion: 1, selectedLevels: [], feedback: "Samo tekst" });
    expect(shownLevels(MARKS, new Set(["k3"]))).toEqual([]);
  });
  it("a text over the limit is refused, never cut", () => {
    expect(studentText("a".repeat(STUDENT_TEXT_MAX))).toHaveLength(STUDENT_TEXT_MAX);
    expect(studentText("a".repeat(STUDENT_TEXT_MAX + 1))).toBeUndefined();
    expect(inputOf(1, MARKS, new Set(["k1"]), "a".repeat(STUDENT_TEXT_MAX + 1))).toBeNull();
  });
  it("the confirmation lists criteria alphabetically with the level label", () => {
    const input = inputOf(1, MARKS, new Set(["k1", "k2"]), "")!;
    expect(previewRows(RUBRIC, input)).toEqual([{ title: "Argument", level: "Početna" }, { title: "Stil", level: "Izvrsna" }]);
  });
  it("dates read in Zagreb time and an unreadable instant is null", () => {
    expect(publishedDate("2026-12-13T23:30:00.000Z")).toMatch(/14\.\s*prosinca\s*2026/);
    expect(publishedDate("nije datum")).toBeNull();
  });
  it("texts name no grade, sum or ranking", () => {
    expect(JSON.stringify(assessmentPublicationHr)).not.toMatch(/bod|zbroj ukupno|ocjena|poredak|sumnji/i);
  });
});

const ok = (body: unknown) => ({ ok: true, status: 200, body });
const callOf = (answer: unknown) => vi.fn(async () => answer) as unknown as Call & ReturnType<typeof vi.fn>;
const INPUT = { rubricVersion: 1, selectedLevels: [{ criterionId: "k1", level: 2 as const }], feedback: "Tekst" };
const SENT = { id: "p1", rubricVersion: 1, selectedLevels: [{ criterionId: "k1", level: 2 }], feedback: "Tekst", replaces: null, publishedAt: "2026-12-13T10:00:00.000Z" };

describe("publishAssessment", () => {
  it("is published only when the answer repeats what was sent", async () => {
    const call = callOf(ok(SENT));
    expect(await publishAssessment(call, "d1", INPUT, "s1")).toEqual({ kind: "published", id: "p1", publishedAt: SENT.publishedAt, replaces: null });
    expect(call.mock.calls[0]![1]).toMatchObject({ params: { documentId: "d1" }, body: { ...INPUT, expectedSubmissionId: "s1" } });
    expect((await publishAssessment(callOf(ok({ ...SENT, feedback: "Drugi" })), "d1", INPUT, "s1")).kind).toBe("unconfirmed");
    expect((await publishAssessment(callOf(ok({ ...SENT, selectedLevels: [] })), "d1", INPUT, "s1")).kind).toBe("unconfirmed");
    expect((await publishAssessment(callOf(ok({ ...SENT, publishedAt: "x" })), "d1", INPUT, "s1")).kind).toBe("unconfirmed");
  });
  it("a work that was not submitted is published as shown without a submission", async () => {
    const call = callOf(ok(SENT));
    await publishAssessment(call, "d1", INPUT, null);
    expect((call.mock.calls[0]![1] as { body: object }).body).toEqual({ ...INPUT, expectedSubmissionId: null, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });
  it("maps refusals; a foreign work reads as not found", async () => {
    // Each answer is a first attempt: a work of its own, so no earlier unknown attempt shares its key.
    let work = 0;
    const f = (status: number, code = "x") => publishAssessment(callOf({ ok: false, status, code }), `refused-${work += 1}`, INPUT, "s1").then((a) => a.kind);
    expect(await f(401)).toBe("signedOut");
    expect(await f(403)).toBe("notFound");
    expect(await f(404)).toBe("notFound");
    expect(await f(409)).toBe("conflict");
    expect(await f(422)).toBe("invalid");
    expect(await f(503)).toBe("unconfirmed");
    expect(await f(0, "network")).toBe("unconfirmed");
    expect(await f(429)).toBe("unavailable");
    expect(await f(0, "client_rejected")).toBe("invalid");
    expect((await publishAssessment((async () => { throw new Error("x"); }) as unknown as Call, "d1", INPUT, "s1")).kind).toBe("unconfirmed");
  });
});
