// @vitest-environment jsdom
// The text of "Podrijetlo teksta" on paper: a part that was not typed carries its kind in words, typed text carries none,
// and the page reads the text once for the paper and for "Nastanak po odlomcima". Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { DOCUMENT, fakeMatchCall } from "../../../shared/provenance/fake-match";
import { placeRanges } from "../../../shared/provenance/marked-text";
import { readOfParts } from "../../../shared/provenance/composition-parts";
import { markedTextMessages as t } from "../../../shared/provenance/text-messages.hr";
import type { TextRead } from "../../../shared/provenance/text-read";
import { OriginBody } from "./OriginBody";
import { OriginView } from "./OriginView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEXT: TextRead = { kind: "text", text: placeRanges(3, [{ id: "p1", heading: false, text: "Zalijepljeno pa tipkano." }], [
  { blockId: "p1", start: 0, end: 12, kind: "pasted_unknown", segmentRef: null },
  { blockId: "p1", start: 12, end: 24, kind: "typed", segmentRef: null },
]) };
const READY = readOfParts([{ kind: "typed", percent: 62 }, { kind: "pasted_unknown", percent: 38 }]);

describe("the origin of the text, drawn", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const render = async (node: ReturnType<typeof h>) => {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root?.render(node); });
  };
  const paper = () => host.querySelector('[aria-labelledby="tekst-s-oznakama"][role="region"]');

  it("marks only what was not typed, in words, from one read of the text", async () => {
    const asked: string[] = [];
    await render(h(OriginBody, { read: READY, onRetry: () => {}, documentId: DOCUMENT, matchCall: fakeMatchCall({ kind: "none" }).call,
      textCall: async (id: string) => { asked.push(id); return TEXT; } }));
    expect(asked).toEqual([DOCUMENT]);
    expect([...paper()!.querySelectorAll("[data-origin]")].map((n) => n.textContent)).toEqual(["Zalijepljeno"]);
    expect(paper()!.textContent).toBe(`Zalijepljeno (${t.kind("pasted_unknown")})  pa tipkano.`);
  });

  it("draws no paper when the text cannot be read", async () => {
    await render(h(OriginBody, { read: READY, onRetry: () => {}, documentId: DOCUMENT, matchCall: fakeMatchCall({ kind: "none" }).call, textCall: async () => ({ kind: "unavailable" as const }) }));
    expect(paper()).toBeNull();
  });

  it("gives each part of the strip the share of its row, without a style in the server's HTML", async () => {
    await render(h(OriginView, { read: READY, onRetry: () => {} }));
    const parts = [...host.querySelectorAll<HTMLElement>('[aria-hidden="true"] > [data-origin]')];
    expect(parts.map((n) => [n.dataset.origin, n.style.flexGrow])).toEqual([["typed", "62"], ["pasted_unknown", "38"]]);
  });
});
