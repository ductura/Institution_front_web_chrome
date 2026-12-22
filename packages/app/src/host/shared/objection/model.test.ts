// NF-N-PRIGOVOR-WEB: the student's objection model with a test double for the client. Invented texts only.
import { describe, expect, it, vi } from "vitest";

import { objectionHr } from "./messages.hr";
import {
  fileObjection, objectionOf, OBJECTION_MAX, readObjections, sortObjections, textLength, validText, type Objection,
} from "./model";

const P1 = "00000000-0000-4000-8000-0000000000a1";
const row = (over: Record<string, unknown> = {}) => ({
  id: "00000000-0000-4000-8000-0000000000b1", publicationId: P1, criterionId: "tema", nodeId: null, text: "Ne slažem se s razinom.",
  state: "received", answer: null, correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null, ...over,
});
const call = (answer: unknown) => vi.fn(async () => answer) as never;
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const bad = (status: number, code = "x") => ({ ok: false, status, code });
const WINDOW = { publicationId: P1, openUntil: "2026-12-20T22:59:59.000Z", open: true };

describe("objection text", () => {
  it("counts code points, refuses blank text and more than the limit", () => {
    expect(textLength("a😀")).toBe(2);
    expect(validText("   ")).toBe(false);
    expect(validText("Prigovor")).toBe(true);
    expect(validText("a".repeat(OBJECTION_MAX))).toBe(true);
    expect(validText("a".repeat(OBJECTION_MAX + 1))).toBe(false);
  });
});

describe("objectionOf", () => {
  it("accepts the three states in their consistent shapes", () => {
    expect(objectionOf(row())?.state).toBe("received");
    expect(objectionOf(row({ state: "answered", answer: "Pregledano.", answeredAt: "2026-12-12T09:00:00.000Z" }))?.state).toBe("answered");
    expect(objectionOf(row({ state: "corrected", answer: "Ispravljeno.", answeredAt: "2026-12-12T09:00:00.000Z", correctedPublicationId: P1 }))?.state).toBe("corrected");
  });
  it("refuses a row that mixes states, has an unknown state or a bad date", () => {
    expect(objectionOf(row({ answer: "Odgovor bez stanja." }))).toBeNull();
    expect(objectionOf(row({ state: "answered" }))).toBeNull();
    expect(objectionOf(row({ state: "corrected", answer: "x", answeredAt: "2026-12-12T09:00:00.000Z" }))).toBeNull();
    expect(objectionOf(row({ state: "rejected" }))).toBeNull();
    expect(objectionOf(row({ createdAt: "jučer" }))).toBeNull();
    expect(objectionOf(null)).toBeNull();
  });
});

describe("sortObjections", () => {
  const o = (id: string, criterionId: string | null, createdAt: string) => ({ ...objectionOf(row({ id, criterionId, createdAt }))! });
  it("is alphabetical by criterion title, the whole assessment first, then by day filed", () => {
    const titles: Record<string, string> = { t: "Tema", a: "Argument" };
    const sorted = sortObjections([o("1", "t", "2026-12-11T09:00:00.000Z"), o("2", null, "2026-12-12T09:00:00.000Z"), o("3", "a", "2026-12-13T09:00:00.000Z"), o("4", "a", "2026-12-11T09:00:00.000Z")], (id) => titles[id]!);
    expect(sorted.map((x: Objection) => x.id)).toEqual(["2", "4", "3", "1"]);
  });
});

describe("readObjections", () => {
  it("reads the period and the own objections, possibly none or no period", async () => {
    const r = await readObjections(call(ok({ window: WINDOW, objections: [row()] })), "d1");
    expect(r).toMatchObject({ kind: "ready", window: WINDOW });
    expect(r.kind === "ready" && r.objections).toHaveLength(1);
    expect(await readObjections(call(ok({ window: null, objections: [] })), "d1")).toEqual({ kind: "ready", window: null, objections: [] });
  });
  it("401 is signed out, 404 not found; anything else, a throw or a broken shape is unavailable, never an empty list", async () => {
    expect(await readObjections(call(bad(401, "unauthorized")), "d1")).toEqual({ kind: "signedOut" });
    expect(await readObjections(call(bad(404, "not_found")), "d1")).toEqual({ kind: "notFound" });
    expect(await readObjections(call(bad(503, "unavailable")), "d1")).toEqual({ kind: "unavailable" });
    expect(await readObjections(vi.fn(async () => { throw new Error("net"); }) as never, "d1")).toEqual({ kind: "unavailable" });
    expect(await readObjections(call(ok({ window: WINDOW, objections: [row({ state: "x" })] })), "d1")).toEqual({ kind: "unavailable" });
    expect(await readObjections(call(ok({ window: { ...WINDOW, open: "da" }, objections: [] })), "d1")).toEqual({ kind: "unavailable" });
    expect(await readObjections(call(ok({ objections: [] })), "d1")).toEqual({ kind: "unavailable" });
  });
});

describe("fileObjection", () => {
  const input = { publicationId: P1, criterionId: "tema", text: "Ne slažem se s razinom." };
  it("is filed only when the answer repeats the publication, the criterion and the text, in the state received", async () => {
    const c = call(ok({ objection: row() }, 201));
    expect(await fileObjection(c, "d1", input)).toMatchObject({ kind: "filed" });
    expect(await fileObjection(call(ok({ objection: row({ text: "Drugi tekst." }) }, 201)), "d1", input)).toEqual({ kind: "unavailable" });
    expect(await fileObjection(call(ok({ objection: row({ criterionId: null }) }, 201)), "d1", input)).toEqual({ kind: "unavailable" });
    expect(await fileObjection(call(ok({ objection: row({ publicationId: "00000000-0000-4000-8000-0000000000a2" }) }, 201)), "d1", input)).toEqual({ kind: "unavailable" });
    expect(await fileObjection(call(ok({ objection: row({ state: "answered", answer: "x", answeredAt: "2026-12-12T09:00:00.000Z" }) }, 201)), "d1", input)).toEqual({ kind: "unavailable" });
  });
  it("sends the contract body and the document id", async () => {
    const c = vi.fn(async () => ok({ objection: row() }, 201));
    await fileObjection(c as never, "d1", input);
    expect(c).toHaveBeenCalledWith("student.assessment-objection.post", { params: { documentId: "d1" }, query: undefined, body: { publicationId: P1, text: input.text, criterionId: "tema", nodeId: null } });
  });
  it("a blank or too long text never reaches the server", async () => {
    const c = vi.fn();
    expect(await fileObjection(c as never, "d1", { ...input, text: "  " })).toEqual({ kind: "invalid" });
    expect(await fileObjection(c as never, "d1", { ...input, text: "a".repeat(OBJECTION_MAX + 1) })).toEqual({ kind: "invalid" });
    expect(c).not.toHaveBeenCalled();
  });
  it("maps the refusals: closed period, changed state, invalid, signed out, not found, anything else unavailable", async () => {
    expect(await fileObjection(call(bad(409, "not_open")), "d1", input)).toEqual({ kind: "closed" });
    expect(await fileObjection(call(bad(409, "conflict")), "d1", input)).toEqual({ kind: "conflict" });
    expect(await fileObjection(call(bad(422, "invalid_input")), "d1", input)).toEqual({ kind: "invalid" });
    expect(await fileObjection(call(bad(401, "unauthorized")), "d1", input)).toEqual({ kind: "signedOut" });
    expect(await fileObjection(call(bad(404, "not_found")), "d1", input)).toEqual({ kind: "notFound" });
    expect(await fileObjection(call(bad(503, "unavailable")), "d1", input)).toEqual({ kind: "unavailable" });
    expect(await fileObjection(vi.fn(async () => { throw new Error("net"); }) as never, "d1", input)).toEqual({ kind: "unavailable" });
  });
});

describe("messages", () => {
  const flat = JSON.stringify([objectionHr.heading, objectionHr.lead, ...Object.values(objectionHr.states), objectionHr.closed("1. siječnja"), objectionHr.openUntil("1. siječnja"), objectionHr.correctedNote, objectionHr.conflict, objectionHr.invalid, objectionHr.failed]);
  it("say every state in words and name no number, rank, sum or suspicion", () => {
    expect(Object.keys(objectionHr.states)).toEqual(["received", "answered", "corrected"]);
    expect(flat).not.toMatch(/%|\bbod|zbroj|rang|sumnj|\bAI\b|umjetn/i);
  });
  it("explain a closed period instead of leaving a button", () => {
    expect(objectionHr.closed("1. siječnja")).toContain("više ne može uložiti");
  });
});
