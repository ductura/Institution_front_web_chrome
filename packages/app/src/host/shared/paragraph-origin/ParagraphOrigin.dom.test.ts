// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { replayEntry } from "../replay-entry/entry";
import { markedTextReader, type TextCall, type TextRead } from "../provenance/text-read";
import { paragraphOriginMessages as t } from "./messages.hr";
import ParagraphOrigin from "./ParagraphOrigin";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented work and text; no real person or work.
const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "izmisljeni-rad-7";
const H = "00000000-0000-4000-8000-0000000000c1";
const P1 = "00000000-0000-4000-8000-0000000000c2";
const P2 = "00000000-0000-4000-8000-0000000000c3";
const P3 = "00000000-0000-4000-8000-0000000000c4";
const paragraph = (id: string, text: string) => ({ type: "paragraph", id, children: [{ type: "text", text, marks: [] }] });
const DOC = {
  schemaVersion: 3,
  nodes: [
    { type: "heading", id: H, level: 1, children: [{ type: "text", text: "Ogledni uvod", marks: [] }] },
    paragraph(P1, "Vlastita rečenica napisana ovdje."),
    paragraph(P2, "Zalijepljeni dio. Tipkani dio teksta."),
    paragraph(P3, "Uneseno bez tipkanja."),
  ],
};
const seg = (blockId: string, start: number, end: number, kind: string, unknownInput?: true) =>
  ({ blockId, start, end, kind, segmentRef: null, ...(unknownInput ? { unknownInput } : {}) });
const SEGMENTS = [
  seg(P1, 0, 33, "typed"),
  seg(P2, 0, 17, "pasted_unknown"),
  seg(P2, 17, 37, "typed"),
  seg(P3, 0, 21, "pasted_unknown", true),
];
const SEGMENTS_PATH = `/api/v1/works/${DOCUMENT}/origin-segments`;
const VERSION_PATH = `/api/v1/works/${DOCUMENT}/versions/6`;

function transportOf(answers: Record<string, () => Response>) {
  return vi.fn<typeof fetch>(async (url) => {
    const path = new URL(String(url)).pathname;
    const answer = answers[path];
    if (answer === undefined) throw new Error(`unexpected ${path}`);
    return answer();
  });
}

describe("NAST-POVIJEST-NASTANKA: Nastanak po odlomcima, mounted", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (textCall: TextCall) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ParagraphOrigin, { documentId: DOCUMENT, textCall })); });
    await act(async () => { await Promise.resolve(); });
    return host;
  };

  it("R-53: each row leads to its own paragraph in the replay, only where one is given", async () => {
    const textCall = markedTextReader({ baseUrl: ORIGIN, fetchImpl: transportOf({
      [SEGMENTS_PATH]: () => Response.json({ revision: 6, segments: SEGMENTS }),
      [VERSION_PATH]: () => Response.json({ revision: 6, document: JSON.stringify(DOC) }),
    }) });
    expect((await mount(textCall)).querySelectorAll("tbody a")).toHaveLength(0);
    act(() => root?.unmount());
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root?.render(h(ParagraphOrigin, { documentId: DOCUMENT, textCall, replayHref: "/r" })); });
    await act(async () => { await Promise.resolve(); });
    const ids = [...host.querySelectorAll("tbody a")].map((a) => replayEntry(new URL(a.getAttribute("href")!, "https://x").search, "/w", "teacher").target);
    expect(ids).toEqual([2, 3].map((i) => ({ kind: "paragraph", id: DOC.nodes[i]!.id })));
  });

  it("reads through the generated client and lists only paragraphs with pasted or unconfirmed input, in text order", async () => {
    const transport = transportOf({
      [SEGMENTS_PATH]: () => Response.json({ revision: 6, segments: SEGMENTS }),
      [VERSION_PATH]: () => Response.json({ revision: 6, document: JSON.stringify(DOC) }),
    });
    const host = await mount(markedTextReader({ baseUrl: ORIGIN, fetchImpl: transport }));
    expect(transport.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([SEGMENTS_PATH, VERSION_PATH]);
    const rows = [...host.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("th, td")].map((cell) => cell.textContent));
    expect(rows).toEqual([
      ["3. odlomak: Zalijepljeni dio. Tipkani dio teksta.", "46 %", "0 %", "0 %"],
      ["4. odlomak: Uneseno bez tipkanja.", "0 %", "100 %", "0 %"],
    ]);
    expect(host.querySelector("[data-paragraph-origin-unrecorded]")).toBeNull();
    expect(host.textContent).toContain(t.revision(6));
    expect(host.textContent).toContain(t.others(1));
    expect(host.querySelectorAll("th button")).toHaveLength(0);
    expect(host.textContent).toContain("Nije dokaz autorstva.");
  });

  it("lists a paragraph without recorded ranges as unrecorded, not under 'no paste' (PRODUCT §5 rule 3)", async () => {
    const transport = transportOf({
      [SEGMENTS_PATH]: () => Response.json({ revision: 6, segments: [seg(P1, 0, 33, "typed")] }),
      [VERSION_PATH]: () => Response.json({ revision: 6, document: JSON.stringify(DOC) }),
    });
    const host = await mount(markedTextReader({ baseUrl: ORIGIN, fetchImpl: transport }));
    const rows = [...host.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("th, td")].map((cell) => cell.textContent));
    expect(rows).toEqual([
      ["3. odlomak: Zalijepljeni dio. Tipkani dio teksta.", "0 %", "0 %", "100 %"],
      ["4. odlomak: Uneseno bez tipkanja.", "0 %", "0 %", "100 %"],
    ]);
    expect(host.querySelector("[data-paragraph-origin-none]")).toBeNull();
    expect(host.querySelector("[data-paragraph-origin-unrecorded]")?.textContent).toBe(t.unrecordedNote);
    expect([...host.querySelectorAll("thead th")].map((th) => th.textContent)).toContain("Bez zapisa o načinu unosa");
    expect(host.textContent).not.toContain("Praznina u zapisu");
    expect(host.textContent).toContain(t.others(1));
  });

  it("says a work of somebody else is not found (404) and never shows a table", async () => {
    const transport = transportOf({ [SEGMENTS_PATH]: () => Response.json({ code: "not_found" }, { status: 404 }) });
    const host = await mount(markedTextReader({ baseUrl: ORIGIN, fetchImpl: transport }));
    expect(host.textContent).toContain(t.notFound);
    expect(host.querySelector("table")).toBeNull();
  });

  it("does not show an empty table as a fact when nothing was recorded, and tells loading from failure", async () => {
    const none = await mount(async () => ({ kind: "noRanges" }));
    expect(none.textContent).toContain(t.noRanges);
    expect(none.querySelector("table")).toBeNull();
    act(() => root?.unmount());
    const other = await mount(async () => ({ kind: "notSubmitted" }));
    expect(other.textContent).toContain(t.notSubmitted);
    expect(other.textContent).not.toContain(t.noRanges);
    expect(other.querySelector("table")).toBeNull();
    act(() => root?.unmount());
    document.body.innerHTML = "";

    let release: (value: TextRead) => void = () => {};
    const pending = new Promise<TextRead>((resolve) => { release = resolve; });
    const calls: string[] = [];
    const host = await mount(async (documentId) => { calls.push(documentId); return calls.length === 1 ? pending : { kind: "noRanges" }; });
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.loading);
    expect(host.querySelector("section")?.getAttribute("aria-busy")).toBe("true");
    await act(async () => { release({ kind: "unavailable" }); await pending; });
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.unavailable);
    await act(async () => { host.querySelector("button")?.click(); await Promise.resolve(); });
    expect(calls).toEqual([DOCUMENT, DOCUMENT]);
    expect(host.textContent).toContain(t.noRanges);
  });

  it("treats a failed read as unavailable, not as a work without paste", async () => {
    const host = await mount(async () => { throw new Error("offline"); });
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.unavailable);
    expect(host.textContent).not.toContain(t.none);
  });

  it("is mounted on the teacher's process summary page", () => {
    const pages = readFileSync(join(import.meta.dirname, "..", "..", "teacher", "work", "pages.tsx"), "utf8");
    expect(pages).toContain('import ParagraphOrigin from "../../shared/paragraph-origin/ParagraphOrigin";');
    expect(pages).toMatch(/after=\{<>.*<ParagraphOrigin documentId=\{documentId\} replayHref=\{replayHref\} \/>/);
  });
});
