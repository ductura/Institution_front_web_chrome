// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { replayBlockWith } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";
import { ParagraphDialog } from "./ParagraphDialog";
import { paragraphLinks } from "./paragraph-links";
import { linkMessages as m } from "./paragraph-links.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const paragraph = (id: string, ...targets: string[]) => ({
  type: "paragraph", id, children: [
    { type: "text", text: "Uvod", marks: [] },
    ...targets.map(targetId => ({ type: "crossReference", targetId })),
  ],
}) as DocumentNodeV3;
const heading = { ...paragraph("h"), type: "heading", level: 1 } as DocumentNodeV3;
const nodes = [paragraph("a", "h", "h"), heading, paragraph("b", "h"), paragraph("c")];

describe("paragraph links in the displayed snapshot", () => {
  it("uses explicit targets once per direction, never matching text", () => {
    const links = (id: string) => paragraphLinks({ nodes, id, complete: true })!;
    expect(links("a").outgoing.map(p => p.position)).toEqual([2]);
    expect(links("h").incoming.map(p => p.position)).toEqual([1, 3]);
    expect(links("c")).toMatchObject({ incoming: [], outgoing: [], broken: 0 });
  });

  it("keeps rich destinations that replay projects as plain paragraphs", () => {
    const code = replayBlockWith(paragraph("code"), [], { id: "code", type: "codeBlock", children: [] } as unknown as DocumentNodeV4);
    const links = paragraphLinks({ nodes: [code, paragraph("p", "code")], id: "p", complete: false });
    expect(links?.outgoing.map(p => p.node)).toEqual([code]);
  });

  it("distinguishes missing and invalid targets from gaps and unavailable snapshots", () => {
    const snapshot = { nodes: [paragraph("a", "missing", "b"), paragraph("b")], id: "a", complete: true };
    expect(paragraphLinks(snapshot)).toMatchObject({ broken: 2, unknown: 0, outgoing: [] });
    expect(paragraphLinks({ ...snapshot, complete: false })).toMatchObject({ broken: 0, unknown: 2 });
    expect(paragraphLinks({ ...snapshot, nodes: null })).toBeNull();
    expect(paragraphLinks({ ...snapshot, id: "removed" })).toBeNull();
    expect(paragraphLinks({ ...snapshot, nodes: [paragraph("a"), heading, heading] })).toBeNull();
  });

  it("opens only a resolved neighbour without seeking or retaining a link from another state", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const onOpen = vi.fn();
    const onJump = vi.fn();
    const render = (blocks: DocumentNodeV3[], complete: boolean) => act(() => root.render(createElement(ParagraphDialog, {
      ordinal: 1, changes: [], isScoped: true, narrowed: false, onOnly: vi.fn(), onWhole: vi.fn(), onClose: vi.fn(), onJump,
      links: { nodes: blocks, id: "a", complete, onOpen },
    })));
    render(nodes, true);
    const button = () => host.querySelector<HTMLButtonElement>("ul.popis button");
    act(() => button()!.click());
    expect(onOpen).toHaveBeenCalledWith("h");
    expect(onJump).not.toHaveBeenCalled();
    render([paragraph("a", "h")], false);
    expect(button()).toBeNull();
    expect(host.textContent).toContain(m.unknown(1));
    expect(host.textContent).not.toContain(m.broken(1));
    render([paragraph("a", "h")], true);
    expect(host.textContent).toContain(m.broken(1));
    render([], true);
    expect(host.textContent).toContain(m.unavailable);
    expect(host.textContent).not.toContain(m.none);
    act(() => root.unmount());
    host.remove();
  });
});
