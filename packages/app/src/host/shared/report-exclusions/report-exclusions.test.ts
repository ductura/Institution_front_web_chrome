import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { forbiddenInReview } from "../work-review/forbidden";
import { exclusionText } from "./messages.hr";
import { activeKeys, candidatesOf, checkText, exclusionRows, labelMap, targetKey } from "./model";
import { exclusionsPort } from "./port";
import { ReportExclusionsView } from "./ReportExclusions";
import { ACTIVE, BLOCK, DOCUMENT, MESSAGE, RESTORED } from "./fake";

const ORIGIN = "https://ductura.example.invalid";
const noop = async () => "ok" as const;

describe("model", () => {
  it("keys one item the same whatever exclusion names it, and only an unrestored exclusion is active", () => {
    expect(targetKey(ACTIVE.target)).toBe(`o:3:${BLOCK}:10:48`);
    expect(targetKey(RESTORED.target)).toBe(`a:seg-1:${MESSAGE}`);
    expect([...activeKeys([ACTIVE, RESTORED])]).toEqual([targetKey(ACTIVE.target)]);
  });

  it("offers the marked ranges that are not typed and every finding, in the server's order", () => {
    const out = candidatesOf(3, [
      { blockId: BLOCK, start: 0, end: 9, kind: "typed" },
      { blockId: BLOCK, start: 10, end: 48, kind: "pasted_known" },
    ], [{ segmentRef: "seg-1", messageId: MESSAGE }]);
    expect(out.map((c) => c.label)).toEqual(["Zalijepljeno, podrijetlo poznato, odlomak 1, znakovi 11 do 48", "Podudaranje s odgovorom pomoćnika, nalaz 1"]);
    expect(out[0]!.target).toEqual({ kind: "origin_segment", revision: 3, blockId: BLOCK, start: 10, end: 48 });
    expect(candidatesOf(null, [{ blockId: BLOCK, start: 0, end: 9, kind: "pasted_known" }], [])).toEqual([]);
  });

  it("names input without a key (dictation) apart from a paste, as the server sends it", () => {
    const range = { blockId: BLOCK, start: 0, end: 9, kind: "pasted_unknown" };
    const labels = (extra: object) => candidatesOf(3, [{ ...range, ...extra }], []).map((c) => c.label);
    expect(labels({ unknownInput: true })).toEqual(["Uneseno bez tipkanja, izvor nije opažen, odlomak 1, znakovi 1 do 9"]);
    expect(labels({})).toEqual(["Zalijepljeno, podrijetlo nepoznato, odlomak 1, znakovi 1 do 9"]);
  });

  it("ED-POB-37: offers no range of a note, as the target would name the paragraph's own words", () => {
    const other = "00000000-0000-4000-8000-0000000000c9";
    const out = candidatesOf(3, [
      { blockId: other, start: 0, end: 9, kind: "pasted_unknown", note: 0 },
      { blockId: BLOCK, start: 0, end: 9, kind: "pasted_known" },
    ], []);
    expect(out.map((c) => c.label)).toEqual(["Zalijepljeno, podrijetlo poznato, odlomak 1, znakovi 1 do 9"]);
  });

  it("names the actor by role when the provider gave no name, and keeps the restoration on the row of its exclusion", () => {
    const rows = exclusionRows([ACTIVE, RESTORED], labelMap([]));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ active: true, restored: null, reason: "Predložak zadatka" });
    expect(rows[1]!.excluded).toContain("mentor");
    expect(rows[1]!.excluded).not.toContain("null");
    expect(rows[1]).toMatchObject({ active: false });
    expect(rows[1]!.restored).toContain("Ipak nije citat.");
  });

  it("names an item that is not among today's candidates without inventing a kind, a block or a number", () => {
    const rows = exclusionRows([ACTIVE, RESTORED], new Map());
    expect(rows[0]!.item).toBe("Raspon iz ranije verzije rada, znakovi 11 do 48");
    expect(rows[1]!.item).toBe("Nalaz podudaranja koji više nije u izvještaju");
  });

  it("holds the text to what the server takes: required, NFC, 2000 characters, no control character", () => {
    expect(checkText("   ")).toEqual({ ok: false, error: "empty" });
    expect(checkText("a".repeat(2001))).toEqual({ ok: false, error: "tooLong" });
    expect(checkText("a".repeat(2000)).ok).toBe(true);
    expect(checkText("a\u0000b")).toEqual({ ok: false, error: "badChars" });
    expect(checkText("a\nb\tc").ok).toBe(true);
    expect(checkText("e\u0301")).toEqual({ ok: true, text: "\u00e9" });
  });

  it("uses no forbidden term in the interface copy", () => {
    for (const value of Object.values(exclusionText)) if (typeof value === "string") expect(forbiddenInReview(value)).toEqual([]);
  });
});

describe("port", () => {
  const transport = (respond: (url: string, init?: RequestInit) => Response | Error) => vi.fn<typeof fetch>(async (url, init) => {
    const r = respond(String(url), init);
    if (r instanceof Error) throw r;
    return r;
  });
  const exclusion = { ...ACTIVE };

  it("reads the history from work.report-exclusions.get", async () => {
    const fetchImpl = transport(() => Response.json({ exclusions: [exclusion] }));
    expect(await exclusionsPort({ baseUrl: ORIGIN, fetchImpl }).list(DOCUMENT)).toEqual({ kind: "ready", exclusions: [exclusion] });
    expect(String(fetchImpl.mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/works/${DOCUMENT}/report-exclusions`);
  });

  it("tells signed out, not found and unavailable apart; an empty id is not found without a request", async () => {
    const status = (code: number) => exclusionsPort({ baseUrl: ORIGIN, fetchImpl: transport(() => new Response("{}", { status: code })) }).list(DOCUMENT);
    expect(await status(401)).toEqual({ kind: "signedOut" });
    expect(await status(404)).toEqual({ kind: "notFound" });
    expect(await status(403)).toEqual({ kind: "notFound" });
    expect(await status(500)).toEqual({ kind: "unavailable" });
    const fetchImpl = transport(() => new Error("offline"));
    expect(await exclusionsPort({ baseUrl: ORIGIN, fetchImpl }).list(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await exclusionsPort({ baseUrl: ORIGIN, fetchImpl }).list("")).toEqual({ kind: "notFound" });
  });

  it("posts the target, the reason and the text, and maps the server's answers", async () => {
    const fetchImpl = transport(() => Response.json(exclusion, { status: 201 }));
    const port = exclusionsPort({ baseUrl: ORIGIN, fetchImpl });
    expect(await port.exclude(DOCUMENT, ACTIVE.target, "quotation", "Citat.")).toBe("ok");
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/works/${DOCUMENT}/report-exclusions`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ target: ACTIVE.target, reason: "quotation", text: "Citat." });
    const answer = async (code: number) => exclusionsPort({ baseUrl: ORIGIN, fetchImpl: transport(() => new Response("{}", { status: code })) }).exclude(DOCUMENT, ACTIVE.target, "other", "x");
    expect(await answer(403)).toBe("forbidden");
    expect(await answer(404)).toBe("notFound");
    expect(await answer(409)).toBe("conflict");
    expect(await answer(422)).toBe("invalid");
    expect(await answer(401)).toBe("signedOut");
    expect(await answer(429)).toBe("unavailable");
    expect(await answer(500)).toBe("unconfirmed");
    const lost = transport(() => { throw new TypeError("network"); });
    expect(await exclusionsPort({ baseUrl: ORIGIN, fetchImpl: lost }).restore(DOCUMENT, ACTIVE.exclusionId, "x")).toBe("unconfirmed");
  });

  it("posts the restoration with its own text to the exclusion's route", async () => {
    const fetchImpl = transport(() => Response.json(RESTORED, { status: 200 }));
    expect(await exclusionsPort({ baseUrl: ORIGIN, fetchImpl }).restore(DOCUMENT, ACTIVE.exclusionId, "Ipak ne.")).toBe("ok");
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/works/${DOCUMENT}/report-exclusions/${ACTIVE.exclusionId}/restore`);
    expect(JSON.parse(String(init?.body))).toEqual({ text: "Ipak ne." });
  });
});

describe("view", () => {
  const html = (list: Parameters<typeof ReportExclusionsView>[0]["list"], canEdit: boolean) =>
    renderToStaticMarkup(createElement(ReportExclusionsView, { list, candidates: null, canEdit, onRetry: () => {}, onExclude: noop, onRestore: noop }));

  it("draws nothing while loading, signed out or not found, and nothing without a record for a reader who cannot write", () => {
    for (const list of [null, { kind: "signedOut" as const }, { kind: "notFound" as const }, { kind: "ready" as const, exclusions: [] }]) expect(html(list, false)).toBe("");
  });

  it("the student sees the history, with the reason and the restoration, and no control to change it", () => {
    const out = html({ kind: "ready", exclusions: [ACTIVE, RESTORED] }, false);
    expect(out).toContain("Isključeno iz izvještaja");
    expect(out).toContain("Odlomak je iz predloška zadatka.");
    expect(out).toContain("Ipak nije citat.");
    expect(out).not.toContain("<form");
    expect(out).not.toContain(exclusionText.restore);
  });

  it("a failed read says so honestly and offers a retry", () => {
    expect(html({ kind: "unavailable" }, false)).toContain('data-report-exclusions="unavailable"');
  });
});
