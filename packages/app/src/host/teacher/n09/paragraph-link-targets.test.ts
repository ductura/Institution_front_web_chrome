// @vitest-environment jsdom
// R-150: every link in the paragraph's window leads to its target; a broken one is marked and leads nowhere.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";
import { findFootnote } from "./open-footnote";
import { ParagraphDialog } from "./ParagraphDialog";
import { paragraphLinks } from "./paragraph-links";
import { linkMessages as m } from "./paragraph-links.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const anchor = { nodeId: "a", quote: "Uvod", prefix: "", suffix: "", startHint: 0, endHint: 4 };
vi.mock("./made/SessionContext", () => ({
  useThreads: () => new Map([[1, [{ id: "t", number: 3, anchor, revision: 1, comments: [{ id: "c", role: "teacher", body: "Ogledni komentar.", deletedWindow: null }] }]]]),
}));

const source = { id: "s", type: "book", title: "Ogledni izvor", authors: [{ kind: "person", family: "Primjer", given: "Ana" }], year: 2022, place: "Ogledno", publisher: "Ogledna naklada" };
const block = {
  type: "paragraph", id: "a", children: [
    { type: "text", text: "Uvod", marks: [] },
    { type: "citation", sourceId: "s" },
    { type: "citation", sourceId: "gone" },
    { type: "footnote", text: "Ogledna fusnota." },
  ],
} as unknown as DocumentNodeV3;

let done = () => {};
afterEach(() => done());

function open(onClose = vi.fn()) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(createElement(ParagraphDialog, {
    ordinal: 1, changes: [], isScoped: true, narrowed: false, onOnly: vi.fn(), onWhole: vi.fn(), onJump: vi.fn(), onClose,
    links: { nodes: [block], id: "a", complete: true, sources: [source], revision: 1, at: 0, onOpen: vi.fn() },
  })));
  done = () => { act(() => root.unmount()); document.body.innerHTML = ""; };
  return host;
}

const frame = () => act(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));

describe("links of a paragraph lead to their targets", () => {
  it("lists the literature the snapshot cites", () => {
    const links = paragraphLinks({ nodes: [block], id: "a", complete: true, sources: [source] })!;
    expect(links.literature.map(e => e.sourceId)).toEqual(["s"]);
    expect(links.literature[0]!.text).toContain("Ogledni izvor");
    expect(links.missing).toBe(1);
  });

  it("takes a citation to its entry and leaves a broken one without a control", async () => {
    const host = open();
    const citations = host.querySelector("[data-citations]")!;
    expect(citations.querySelectorAll("button")).toHaveLength(1);
    expect(citations.querySelector("[data-broken]")!.textContent).toBe(m.missingSource);
    act(() => citations.querySelector("button")!.click());
    await frame();
    expect(document.activeElement?.id).toBe("rp-source-s");
    expect(document.activeElement?.getAttribute("aria-current")).toBe("true");
  });

  it("opens the comment in place", () => {
    const host = open();
    const button = host.querySelector<HTMLButtonElement>("[data-comments] button")!;
    expect(host.textContent).not.toContain("Ogledni komentar.");
    act(() => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(host.textContent).toContain("Ogledni komentar.");
  });

  it("goes to the footnote at the foot of the sheet, and nowhere when the sheet does not show it", async () => {
    const onClose = vi.fn();
    const host = open(onClose);
    const button = host.querySelector<HTMLButtonElement>("[data-notes-links] button")!;
    act(() => button.click());
    expect(onClose).not.toHaveBeenCalled();
    const sheet = document.body.appendChild(document.createElement("div"));
    sheet.setAttribute("role", "document");
    sheet.innerHTML = '<p data-node-id="a"><sup data-atom="footnote">2</sup></p><div data-sheet-footnotes=""><p><sup>2</sup> Ogledna fusnota.</p></div>';
    expect(findFootnote("a", 1)).toBeNull();
    act(() => button.click());
    expect(onClose).toHaveBeenCalledOnce();
    await frame();
    expect(document.activeElement?.textContent).toBe("2 Ogledna fusnota.");
  });
});
