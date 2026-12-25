import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PAGES, resolve } from "../../../../routes";
import { originText } from "../../../shared/provenance/origin-messages.hr";
import { shareRows } from "../../../shared/provenance/origin-model";
import { OriginView } from "./OriginView";
import { readOfParts } from "../../../shared/provenance/composition-parts";
import { originReader } from "./read";

// Invented work; no real person or text.
const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "izmisljeni-rad-1";
const PARTS = [
  { kind: "typed", percent: 62 }, { kind: "assistant_inserted", percent: 10 }, { kind: "assistant_match", percent: 4 },
  { kind: "imported_file", percent: 12 }, { kind: "pasted_known", percent: 7 }, { kind: "pasted_unknown", percent: 3 },
  { kind: "unknown_input", percent: 2 },
];
/** The same answer as the server sends it: every part with its counts out of 100 characters in 7 changes. */
const ANSWER = { parts: PARTS.map((p) => ({ ...p, characters: p.percent, changes: 1 })), basis: { characters: 100, changes: 7 } };
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
function reader(response: Response | Error) {
  const transport = vi.fn<typeof fetch>();
  if (response instanceof Error) transport.mockRejectedValue(response);
  else transport.mockResolvedValue(response);
  return { transport, read: originReader({ baseUrl: ORIGIN, fetchImpl: transport }) };
}
const html = (read: Parameters<typeof OriginView>[0]["read"]) => renderToStaticMarkup(createElement(OriginView, { read, onRetry: () => {} }));

describe("PIL-P1-SASTAV-STUDENT Podrijetlo teksta", () => {
  it("shows the same rows for the same answer as the teacher's composition model", () => {
    const read = readOfParts(PARTS);
    if (read.kind !== "ready") throw new Error("expected ready");
    const rows = shareRows(read.composition).map((r) => r.label);
    expect(rows).toEqual([
      "Upisano u Ducturi, 62 %", "Umetnuto iz pomoćnika, 10 %", "Podudara se s odgovorom pomoćnika, 4 %",
      "Uvezeno iz datoteke, 12 %", "Zalijepljeno, podrijetlo poznato, 7 %", "Zalijepljeno, podrijetlo nepoznato, 3 %",
      "Uneseno bez tipkanja, izvor nije opažen, 2 %",
    ]);
    const out = html(read);
    for (const row of rows) expect(out).toContain(row.replace(/&/g, "&amp;"));
  });

  it("carries both captions", () => {
    const out = html(readOfParts(PARTS));
    expect(out).toContain("Nepoznato podrijetlo nije prekršaj");
    expect(out).toContain("Ductura ne otkriva alate izvan sebe");
    expect(out).toContain(originText.unknownNotice);
  });

  it("keeps the unknown-origin figure and its explanation in separate paragraphs", () => {
    const out = html(readOfParts(PARTS));
    expect(out).toContain("<p><strong>5 % nepoznato podrijetlo</strong></p>");
    expect(out).toContain(`<p class="note">${originText.unknownNotice}</p>`);
  });

  it("names text entered without typing as unknown origin even when nothing was pasted", () => {
    const out = html(readOfParts(PARTS.map((p) => ({ ...p, percent: p.kind === "typed" ? 97.6 : p.kind === "unknown_input" ? 2.4 : 0 }))));
    expect(out).toContain("<p><strong>2,4 % nepoznato podrijetlo</strong></p>");
    const both = html(readOfParts(PARTS.map((p) => ({ ...p, percent: p.kind === "typed" ? 99.7 : p.kind === "unknown_input" ? 0.2 : p.kind === "pasted_unknown" ? 0.1 : 0 }))));
    expect(both).toContain("<p><strong>0,3 % nepoznato podrijetlo</strong></p>");
  });

  it("keeps a share the server rounds to 0, as the teacher sees it", () => {
    const out = html(readOfParts(PARTS.map((p) => ({
      kind: p.kind, percent: p.kind === "typed" ? 100 : 0, characters: p.kind === "typed" ? 99_990 : p.kind === "pasted_unknown" ? 10 : 0,
    }))));
    expect(out).toContain("Zalijepljeno, podrijetlo nepoznato, manje od 1 %");
    expect(out).toContain("<p><strong>manje od 1 % nepoznato podrijetlo</strong></p>");
    expect(out).not.toContain("Uvezeno iz datoteke");
  });

  it("shows no unknown-origin notice when there is none, and keeps the limits caption", () => {
    const out = html(readOfParts(PARTS.map((p) => ({ ...p, percent: p.kind === "typed" ? 100 : 0 }))));
    expect(out).not.toContain("data-unknown-notice");
    expect(out).toContain("Ductura ne otkriva alate izvan sebe");
  });

  it("reads work.origin-composition-second.get for the one work and turns the answer into the view", async () => {
    const { transport, read } = reader(ok(ANSWER));
    const answer = await read(DOCUMENT);
    expect(answer.kind).toBe("ready");
    expect(String(transport.mock.calls[0]?.[0])).toContain(`/works/${DOCUMENT}/origin-composition/v2`);
  });

  it("maps 401, 404, an unusable answer and a failure to their states, and no text to empty", async () => {
    expect((await reader(new Response("{}", { status: 401 })).read(DOCUMENT)).kind).toBe("signedOut");
    expect((await reader(new Response("{}", { status: 404 })).read(DOCUMENT)).kind).toBe("notFound");
    expect((await reader(ok({ parts: [{ kind: "typed", percent: 1 }] })).read(DOCUMENT)).kind).toBe("unavailable");
    expect((await reader(new Error("offline")).read(DOCUMENT)).kind).toBe("unavailable");
    expect((await reader(new Response("{}", { status: 503 })).read(DOCUMENT)).kind).toBe("unavailable");
    expect(readOfParts(PARTS.map((p) => ({ ...p, percent: 0 }))).kind).toBe("empty");
    expect((await reader(ok({ parts: [] })).read("")).kind).toBe("notFound");
  });

  it("shows a state line, never a composition, while loading or when unavailable", () => {
    expect(html(null)).toContain(originText.loading);
    const out = html({ kind: "unavailable" });
    expect(out).toContain(originText.unavailable);
    expect(out).not.toContain("data-kind");
  });

  it("is a page of the student only", () => {
    expect(PAGES.some((p) => p.path === "/student/radni-prostor/[assignmentId]/podrijetlo-teksta" && p.roles.length === 1 && p.roles[0] === "student")).toBe(true);
    expect(resolve("/student/radni-prostor/abc/podrijetlo-teksta", "student")).toMatchObject({ kind: "page", page: { path: "/student/radni-prostor/[assignmentId]/podrijetlo-teksta" } });
    expect(resolve("/student/radni-prostor/abc/podrijetlo-teksta", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
  });
  it("VIZ-POLIR-4: one card headed Sastav teksta, not a second Podrijetlo teksta", () => {
    const read = readOfParts(PARTS);
    const out = html(read);
    expect(out).toMatch(new RegExp(`<section[^>]*aria-labelledby="([^"]+)"[^>]*><h2 id="\\1"[^>]*>${originText.compositionHeading}</h2>`));
    expect(out.match(/<h2/g)).toHaveLength(1);
    expect(out).not.toContain("<h3>");
    expect(out).not.toContain(`>${originText.title}</h2>`);
  });
});
