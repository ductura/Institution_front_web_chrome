// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import type { CommentThread } from "@/client/comments";
import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { replayBlockWith } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";
import { ParagraphDialog } from "./ParagraphDialog";
import { paragraphComments, paragraphLinks, paragraphRevision } from "./paragraph-links";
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
  it("resolves sources in the same snapshot, including citations inside notes", () => {
    const source = { id: "s", title: "Ogledni izvor", year: 2022 };
    const citation = { type: "citation", sourceId: "s", locator: "5" };
    const block = { ...paragraph("a"), children: [citation, { type: "footnote", text: "", content: [citation] }] } as unknown as DocumentNodeV3;
    const snapshot = { nodes: [block], id: "a", complete: true };
    const links = paragraphLinks({ ...snapshot, sources: [source] })!;
    expect(links.citations.map(c => c.title)).toEqual([source.title, source.title]);
    expect(links.notes[0]).toContain("2022");
    expect(paragraphLinks(snapshot)).toMatchObject({ citations: [], broken: 2 });
    expect(paragraphLinks({ ...snapshot, complete: false })).toMatchObject({ unknown: 2, broken: 0 });
    expect(paragraphLinks({ ...snapshot, sources: [source, source] })?.citations).toEqual([]);
  });

  it("places only a visible original comment on its exact paragraph at the end of its revision", () => {
    const entries = [0, 0, 1].map((segment, i) => ({ entry: "change", change: { index: i + 1, segment } })) as ReplayPlayerEntry[];
    expect([0, 1, 2, 3].map(step => paragraphRevision(entries, step))).toEqual([null, null, 1, 2]);
    const anchor = { nodeId: "a", quote: "Uvod", prefix: "", suffix: "", startHint: 0, endHint: 4 };
    const first = { body: "Ogledni komentar.", deletedWindow: null };
    const threads = [
      { number: 1, anchor, revision: 1, comments: [first] },
      { number: 2, anchor, revision: 2, comments: [first] },
      { number: 3, anchor: { ...anchor, nodeId: "b" }, revision: 1, comments: [first] },
      { number: 4, anchor: { ...anchor, quote: "Kraj" }, revision: 1, comments: [first] },
      { number: 5, anchor, revision: 1, comments: [{ body: null, deletedWindow: "x" }, first] },
      { number: 6, anchor: null, revision: 1, comments: [first] },
    ] as unknown as CommentThread[];
    expect(paragraphComments(paragraph("a"), 1, threads)).toEqual([1]);
    expect(paragraphComments(paragraph("a"), 2, threads)).toEqual([2]);
  });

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
      links: { nodes: blocks, id: "a", complete, onOpen, at: 1 },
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
