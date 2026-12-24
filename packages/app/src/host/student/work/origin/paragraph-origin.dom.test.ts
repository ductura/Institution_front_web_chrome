// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { DOCUMENT, fakeMatchCall } from "../../../shared/provenance/fake-match";
import { placeRanges } from "../../../shared/provenance/marked-text";
import type { OriginRead } from "../../../shared/provenance/origin";
import type { TextCall, TextRead } from "../../../shared/provenance/text-read";
import { paragraphOriginMessages as t } from "../../../shared/paragraph-origin/messages.hr";
import ParagraphOrigin from "../../../shared/paragraph-origin/ParagraphOrigin";
import { OriginBody } from "./OriginBody";
import { readOfParts } from "../../../shared/provenance/composition-parts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented text of the student's own work.
const TEXT: TextRead = { kind: "text", text: placeRanges(3, [
  { id: "p1", heading: false, text: "Zalijepljeno pa tipkano." },
  { id: "p2", heading: false, text: "Samo tipkano." },
], [
  { blockId: "p1", start: 0, end: 12, kind: "pasted_unknown", segmentRef: null },
  { blockId: "p1", start: 12, end: 24, kind: "typed", segmentRef: null },
  { blockId: "p2", start: 0, end: 13, kind: "typed", segmentRef: null },
]) };
const READY = readOfParts([{ kind: "typed", percent: 50 }, { kind: "pasted_unknown", percent: 50 }]);

const rowsOf = (host: HTMLElement) =>
  [...host.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("th, td")].map((cell) => cell.textContent));

// NAST-POVIJEST-NASTANKA and PRODUCT §5 rule 5: the student's "Podrijetlo teksta" draws the teacher's own
// "Nastanak po odlomcima", so the rows of the student's work are the teacher's rows, from the same function.
describe("student's Podrijetlo teksta with Nastanak po odlomcima", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const render = async (node: ReturnType<typeof h>) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(node); });
    await act(async () => { await Promise.resolve(); });
    return host;
  };

  it("shows exactly the rows the teacher's panel shows for the same work", async () => {
    const asked: string[] = [];
    const textCall: TextCall = async (documentId) => { asked.push(documentId); return TEXT; };
    const student = await render(h(OriginBody, { read: READY, onRetry: () => {}, documentId: DOCUMENT, matchCall: fakeMatchCall({ kind: "none" }).call, textCall }));
    const studentRows = rowsOf(student);
    expect(student.textContent).toContain(t.title);
    act(() => root?.unmount()); document.body.innerHTML = "";
    const teacher = await render(h(ParagraphOrigin, { documentId: DOCUMENT, textCall }));
    expect(asked).toEqual([DOCUMENT, DOCUMENT]);
    expect(studentRows).toEqual([["1. odlomak: Zalijepljeno pa tipkano.", "50 %", "0 %", "0 %"]]);
    expect(rowsOf(teacher)).toEqual(studentRows);
  });

  it("is drawn and read whatever the composition read gave, as on the teacher's page (PRODUCT §5 rule 5)", async () => {
    for (const read of [null, { kind: "unavailable" }, { kind: "notFound" }, { kind: "signedOut" }] as const satisfies readonly (OriginRead | null)[]) {
      const asked: string[] = [];
      const host = await render(h(OriginBody, { read, onRetry: () => {}, documentId: DOCUMENT, matchCall: fakeMatchCall({ kind: "none" }).call,
        textCall: async (documentId: string) => { asked.push(documentId); return TEXT; } }));
      expect(host.textContent).toContain(t.title);
      expect(asked).toEqual([DOCUMENT]);
      expect(rowsOf(host)).toEqual([["1. odlomak: Zalijepljeno pa tipkano.", "50 %", "0 %", "0 %"]]);
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });
});
