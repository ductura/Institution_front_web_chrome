// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import ProvenanceMap from "./ProvenanceMap";
import { fakeMatchCall } from "./fake-match";
import { placeRanges } from "./marked-text";
import { readOfParts } from "./model";
import type { ProvenanceCall } from "./read";
import { markedTextMessages as t } from "./text-messages.hr";
import type { TextCall, TextRead } from "./text-read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented work and text.
const DOCUMENT = "izmisljeni-rad-1";
const BLOCKS = [
  { id: "b1", heading: false, text: "Zalijepljena rečenica. Vlastita rečenica." },
  { id: "b2", heading: false, text: "Rečenica iz Asistenta." },
];
const TEXT: TextRead = { kind: "text", text: placeRanges(7, BLOCKS, [
  { blockId: "b1", start: 0, end: 22, kind: "pasted_unknown", segmentRef: null },
  { blockId: "b2", start: 0, end: 22, kind: "assistant_inserted", segmentRef: "odsjecak-1" },
]) };

describe("PG-2 Karta podrijetla: the mounted map with the text of the work", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (call: ProvenanceCall, read: TextRead = TEXT) => {
    const asked: string[] = [];
    const textCall: TextCall = async (documentId) => { asked.push(documentId); return read; };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ProvenanceMap, { documentId: DOCUMENT, call, textCall, matchCall: fakeMatchCall({ kind: "none" }).call })); });
    return { host, asked };
  };
  const button = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("button[data-next-mark]");

  it("reads the text once the work has marks and steps the focus from mark to mark, saying which one", async () => {
    const { host, asked } = await mount(async () => ({ kind: "marked" as const }));
    expect(asked).toEqual([DOCUMENT]);
    expect(host.querySelector('[data-kind="pasted_unknown"]')?.textContent).toBe("Zalijepljena rečenica.");
    expect(host.querySelector("[data-mark-status]")?.textContent).toBe("");
    await act(async () => { button(host)?.click(); });
    expect(document.activeElement?.textContent).toBe("Zalijepljena rečenica.");
    expect(host.querySelector("[data-mark-status]")?.textContent).toBe(t.markStatus(1, 2, "pasted_unknown"));
    await act(async () => { button(host)?.click(); });
    expect(document.activeElement?.getAttribute("data-kind")).toBe("assistant_inserted");
    await act(async () => { button(host)?.click(); });
    expect(document.activeElement?.getAttribute("data-kind")).toBe("pasted_unknown");
    const table = (caption: string) => [...host.querySelectorAll("table")].find((node) => node.querySelector("caption")?.textContent === caption);
    expect(table(t.tableCaption)?.querySelectorAll("tbody tr")).toHaveLength(2);
    // NF-NAS-1: the counts per kind are a table of their own, beside the marks; the typed row is off by default.
    expect(host.querySelector("[data-origin-facts] h4")?.textContent).toBe(t.factsHeading);
    expect([...table(t.factsCaption)?.querySelectorAll("tbody th") ?? []].map((cell) => cell.textContent))
      .not.toContain(t.factKind("typed"));
  });

  it("NF-NAS-6: a kind in the sentence above the text moves the focus to its own segments only", async () => {
    const { host } = await mount(async () => ({ kind: "marked" as const }));
    const show = host.querySelector<HTMLButtonElement>('button[data-show-kind="assistant_inserted"]');
    await act(async () => { show?.click(); });
    expect(document.activeElement?.getAttribute("data-kind")).toBe("assistant_inserted");
    expect(host.querySelector("[data-mark-status]")?.textContent).toBe(t.markStatus(2, 2, "assistant_inserted"));
    await act(async () => { show?.click(); });
    expect(document.activeElement?.getAttribute("data-kind")).toBe("assistant_inserted");
    await act(async () => { host.querySelector<HTMLButtonElement>('button[data-show-kind="pasted_unknown"]')?.click(); });
    expect(document.activeElement?.textContent).toBe("Zalijepljena rečenica.");
  });

  it("NF-NAS-6: the sentence says the server percent of each kind with its basis, then its segments and characters", async () => {
    const parts = [{ kind: "typed", percent: 81.6 }, { kind: "pasted_unknown", percent: 18 }, { kind: "assistant_inserted", percent: 0.4 }];
    const { host } = await mount(async () => readOfParts(parts));
    const lines = [...host.querySelectorAll("[data-fact-sentence] li")].map((li) => li.firstChild?.textContent);
    expect(lines).toEqual([
      t.sentence("assistant_inserted", 1, 22, "manje od 1 % teksta ove verzije"),
      t.sentence("pasted_unknown", 1, 22, "18 % teksta ove verzije"),
    ]);
    expect(lines[1]).toBe("Zalijepljeno, izvor nije opažen: 18 % teksta ove verzije, 1 odsječak, 22 znaka.");
    expect(host.querySelector("[data-fact-sentence]")?.textContent).not.toMatch(/81|ukupno|vjerojatn|autor/i);
  });

  it("turning „Podrijetlo teksta” off hides the words and turns the step off", async () => {
    const { host } = await mount(async () => ({ kind: "marked" as const }));
    const origin = host.querySelector<HTMLInputElement>('input[data-sw="origin"]');
    await act(async () => { origin?.click(); });
    expect(host.querySelector("[data-map-text]")?.getAttribute("data-origin")).toBe("off");
    expect(button(host)?.disabled).toBe(true);
  });

  it("never shows a typed row in the counts, with „Napisano u Ducturi” on or „Podrijetlo teksta” off (D-127)", async () => {
    const { host } = await mount(async () => ({ kind: "marked" as const }));
    const ways = () => [...host.querySelectorAll("[data-origin-facts] tbody th")].map((cell) => cell.textContent);
    await act(async () => { host.querySelector<HTMLInputElement>('input[data-sw="typed"]')?.click(); });
    expect(host.querySelector("[data-map-text]")?.getAttribute("data-typed")).toBe("on");
    expect(ways()).not.toContain(t.factKind("typed"));
    expect(ways().length).toBeGreaterThan(0);
    await act(async () => { host.querySelector<HTMLInputElement>('input[data-sw="origin"]')?.click(); });
    expect(ways()).not.toContain(t.factKind("typed"));
  });

  // PG-2: a work whose only mark is the match with an answer of the Asistent still reads and shows its marked text.
  it("reads the text of a work whose only mark is the assistant match", async () => {
    const parts = [{ kind: "typed", percent: 92 }, { kind: "assistant_inserted", percent: 0 }, { kind: "assistant_match", percent: 8 },
      { kind: "imported_file", percent: 0 }, { kind: "pasted_known", percent: 0 }, { kind: "pasted_unknown", percent: 0 }];
    const matched: TextRead = { kind: "text", text: placeRanges(7, BLOCKS, [{ blockId: "b2", start: 0, end: 22, kind: "assistant_match", segmentRef: "odsjecak-1" }]) };
    const { host, asked } = await mount(async () => readOfParts(parts), matched);
    expect(asked).toEqual([DOCUMENT]);
    expect(host.querySelector('[data-kind="assistant_match"]')?.textContent).toBe("Rečenica iz Asistenta.");
    expect(host.textContent).toContain(t.markLabel("assistant_match", 1));
  });

  it("does not read the text of a work without marks", async () => {
    const { host, asked } = await mount(async () => ({ kind: "noMarks" as const }));
    expect(asked).toEqual([]);
    expect(host.querySelector("[data-marked-text]")).toBeNull();
  });

  it("a failed text read offers a retry that reads again", async () => {
    let answer: TextRead = { kind: "unavailable" };
    const asked: string[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const textCall: TextCall = async (documentId) => { asked.push(documentId); return answer; };
    await act(async () => { root?.render(h(ProvenanceMap, { documentId: DOCUMENT, call: async () => ({ kind: "marked" as const }), textCall, matchCall: fakeMatchCall({ kind: "none" }).call })); });
    expect(host.textContent).toContain(t.unavailable);
    answer = TEXT;
    const retry = [...host.querySelectorAll("button")].find((b) => b.textContent === t.retry);
    await act(async () => { retry?.click(); });
    expect(asked).toEqual([DOCUMENT, DOCUMENT]);
    expect(host.querySelector("[data-marked-text]")).not.toBeNull();
  });
});
