// @vitest-environment jsdom
// Uredjivac-paneli "Isti izraz drugdje": what is looked for after an accepted suggestion, and the jump from place to place.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { TEXT_READ_DELAY_MS } from "../left/use-left";
import { SameElsewhere } from "./SameElsewhere";
import { expressionOf, nextPlace, samePlaces } from "./same-elsewhere";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.replaceChildren(); });
const open = (html: string) => (editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: html }));

describe("expressionOf", () => {
  it("takes the replaced text without its punctuation", () => {
    expect(expressionOf(" dokazuje. ", "upućuje na")).toBe("dokazuje");
  });
  it("asks nothing for a stray mark, a whole passage or text kept inside its replacement", () => {
    expect(expressionOf("i", "te")).toBeNull();
    expect(expressionOf("a".repeat(81), "b")).toBeNull();
    expect(expressionOf("mediji", "lokalni mediji")).toBeNull();
  });
});

describe("samePlaces", () => {
  it("finds whole words only, in any case, and goes round from the last place", () => {
    const { doc } = open("<p>Dokazuje da to dokazuje.</p><p>Nedokazuje, dokazuje</p>").state;
    const places = samePlaces(doc, "dokazuje");
    expect(places).toHaveLength(3);
    expect(nextPlace(places, places[0]!.to)).toBe(places[1]);
    expect(nextPlace(places, places[2]!.to)).toBe(places[0]);
    expect(nextPlace([], 0)).toBeNull();
  });
});

describe("SameElsewhere", () => {
  it("says how many are left, selects them in turn and goes away with the last one", async () => {
    vi.useFakeTimers();
    try {
      const e = open("<p>Prvo dokazuje.</p><p>Drugo dokazuje.</p>");
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      const close = vi.fn();
      await act(async () => root!.render(h(SameElsewhere, { editor: e as never, text: "dokazuje", onClose: close })));
      await act(async () => { vi.advanceTimersByTime(TEXT_READ_DELAY_MS); });
      expect(host.textContent).toContain("„dokazuje” stoji još na 2 mjesta u radu.");
      const [show, shut] = [...host.querySelectorAll("button")];
      const picked = () => e.state.doc.textBetween(e.state.selection.from, e.state.selection.to);
      e.commands.setTextSelection(1);
      await act(async () => show!.click());
      expect(picked()).toBe("dokazuje");
      const first = e.state.selection.from;
      await act(async () => show!.click());
      expect(e.state.selection.from).toBeGreaterThan(first);
      expect(e.getText()).toContain("Prvo dokazuje.");
      await act(async () => shut!.click());
      expect(close).toHaveBeenCalledOnce();
      await act(async () => { e.commands.setContent("<p>Prvo upućuje.</p>"); vi.advanceTimersByTime(TEXT_READ_DELAY_MS); });
      expect(host.textContent).toBe("");
    } finally { vi.useRealTimers(); }
  });
});
