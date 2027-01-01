// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { changeThreadState, listComments, type CommentThread } from "@/client/comments";
import { newNodeId, type CanonicalDocumentV4, type NodeId } from "@/domain/document";
import { createEditorExtensionsV4, replaceWithStoredDocumentV4 } from "@/editor";
import { anchorRange, commentHighlightKey } from "../../../../../editor-core/src/editor/comment-anchor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { TEXT_READ_DELAY_MS } from "../../../../../../src/components/editor/use-editor-read.ts";
import { ToolbarCounters } from "../toolbar/ToolbarCounters";
import { CommentCardHost } from "./CommentCard";
import { requestCommentCard } from "./comment-card";
import { canRemoveCommentNode } from "./guard-node";
import { commentsHr as t } from "./messages.hr";

const fixture = vi.hoisted(() => ({ editor: null as Editor | null }));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => fixture.editor, useLocalSignedOut: () => false }));
vi.mock("@/client/comments", async (original) => ({
  ...await original<typeof import("@/client/comments")>(),
  listComments: vi.fn(),
  changeThreadState: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ids = [
  newNodeId(() => "00000000-0000-4000-8000-000000000001"),
  newNodeId(() => "00000000-0000-4000-8000-000000000002"),
] as const;
const first = "Ogledna tvrdnja.";
const second = "Ogledni primjer.";
const thread = (index: number, nodeId: NodeId, quote: string): CommentThread => ({
  id: "thread-" + index,
  number: index + 1,
  state: "open",
  anchor: { nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length },
  revision: null,
  kind: null,
  comments: [{ id: "comment-" + index, role: "teacher", isOwn: false, body: "Ogledni komentar.", createdWindow: "2026-11-25T10:00:00.000Z", deletedWindow: null }],
});
const work: CanonicalDocumentV4 = {
  schemaVersion: 4,
  sources: [],
  nodes: [first, second].map((text, index) => ({
    type: "paragraph", id: ids[index]!, children: [{ type: "text", text, marks: [] }],
  })),
};

it("places early comments when the work arrives and clears an anchor that no longer resolves", async () => {
  const editorHost = document.createElement("div");
  const reactHost = document.createElement("div");
  document.body.append(editorHost, reactHost);
  const editor = new Editor({
    element: editorHost,
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  const root = createRoot(reactHost);
  fixture.editor = editor;
  vi.mocked(listComments).mockResolvedValueOnce({ kind: "ok", threads: [thread(0, ids[0], first), thread(1, ids[1], second)] });
  const markers = () => [...editorHost.querySelectorAll(".comment-mark")].map((mark) => mark.textContent);
  const counter = () => reactHost.querySelector('[data-counter="cntCmt"]')?.getAttribute("aria-label");
  let decorations = 0;
  // Changes of the text this close together are read once the pause after them passes (use-editor-read).
  const settle = () => act(async () => { await new Promise((done) => setTimeout(done, TEXT_READ_DELAY_MS + 20)); });
  editor.on("transaction", ({ transaction }) => {
    if (transaction.getMeta(commentHighlightKey) !== undefined) decorations += 1;
  });

  try {
    await act(async () => {
      root.render(h(Fragment, null,
        h(CommentCardHost, { documentId: "doc-1", session: null }),
        h(ToolbarCounters, { editor })));
    });
    expect(listComments).toHaveBeenCalledOnce();
    expect(markers()).toEqual([]);
    expect(counter()).toBeUndefined();

    await act(async () => { expect(replaceWithStoredDocumentV4(editor.view, work)).toEqual({ ok: true }); });
    await settle();
    expect(editor.state.doc.firstChild?.attrs.nodeId).toBe(ids[0]);
    expect(markers()).toEqual([first, second]);
    expect(counter()).toBe("Otvoreni komentari: 2");
    expect(listComments).toHaveBeenCalledOnce();

    // An identical quote on another node cannot take the highlight of the moved thread.
    const [anchored, other] = work.nodes;
    const duplicate = { ...anchored!, id: other!.id } as CanonicalDocumentV4["nodes"][number];
    await act(async () => {
      expect(replaceWithStoredDocumentV4(editor.view, { ...work, nodes: [duplicate, anchored!] })).toEqual({ ok: true });
    });
    await settle();
    expect(markers()).toEqual([first]);
    expect(editorHost.querySelector(".comment-mark")?.closest("[data-node-id]")?.getAttribute("data-node-id")).toBe(ids[0]);
    expect(editor.state.doc.lastChild?.attrs.nodeId).toBe(ids[0]);
    expect(listComments).toHaveBeenCalledOnce();
    await act(async () => { expect(replaceWithStoredDocumentV4(editor.view, work)).toEqual({ ok: true }); });
    await settle();

    // This edit preserves the old decoration endpoints when ProseMirror maps the transaction.
    const from = 1 + first.indexOf("tvrdnja");
    await act(async () => { editor.view.dispatch(editor.state.tr.insertText("bilješka", from, from + "tvrdnja".length)); });
    await settle();
    expect(markers()).toEqual([second]);
    expect(counter()).toBe("Otvoreni komentari: 1");
    const placed = decorations;
    await act(async () => { editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false)); });
    expect(decorations).toBe(placed);

    const secondFrom = editor.state.doc.firstChild!.nodeSize + 1 + second.indexOf("primjer");
    await act(async () => { editor.view.dispatch(editor.state.tr.insertText("detalj", secondFrom, secondFrom + "primjer".length)); });
    await settle();
    expect(markers()).toEqual([]);
    expect(counter()).toBeUndefined();
    expect(listComments).toHaveBeenCalledOnce();

    // A teacher comments on the edited passage. Refreshing the list must not
    // alter the document or dispatch another transaction for identical marks.
    const edited = editor.state.doc;
    const updated = thread(2, ids[1], edited.lastChild!.textContent);
    vi.mocked(listComments).mockResolvedValue({ kind: "ok", threads: [updated] });
    const resume = () => act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await resume();
    expect(markers()).toEqual([edited.lastChild!.textContent]);
    const lit = decorations;
    await resume();
    expect(decorations).toBe(lit);
    expect(editor.state.doc).toBe(edited);
    vi.mocked(listComments).mockResolvedValueOnce({ kind: "forbidden" });
    await resume();
    expect(markers()).toEqual([]);
    await resume();
    expect(listComments).toHaveBeenCalledTimes(4);
  } finally {
    await act(async () => { root.unmount(); });
    fixture.editor = null;
    editor.destroy();
    editorHost.remove();
    reactHost.remove();
  }
});

it("indexes each document once for independent comment anchor reads", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });

  try {
    expect(replaceWithStoredDocumentV4(editor.view, work)).toEqual({ ok: true });
    const firstDoc = editor.state.doc;
    const firstScan = vi.spyOn(firstDoc, "descendants");
    const firstAnchor = thread(0, ids[0], first).anchor!;
    const secondAnchor = thread(1, ids[1], second).anchor!;
    const missing = { ...firstAnchor, quote: "Citat kojeg nema." };

    expect(anchorRange(firstDoc, firstAnchor)).toEqual({ from: 1, to: first.length + 1 });
    expect(anchorRange(firstDoc, secondAnchor)).toEqual({
      from: first.length + 3, to: first.length + second.length + 3,
    });
    expect(anchorRange(firstDoc, missing)).toBeNull();
    expect(anchorRange(firstDoc, firstAnchor)).toEqual({ from: 1, to: first.length + 1 });
    expect(firstScan).toHaveBeenCalledTimes(1);

    expect(replaceWithStoredDocumentV4(editor.view, { ...work, nodes: [...work.nodes].reverse() })).toEqual({ ok: true });
    const secondDoc = editor.state.doc;
    const secondScan = vi.spyOn(secondDoc, "descendants");
    expect(anchorRange(secondDoc, secondAnchor)).toEqual({ from: 1, to: second.length + 1 });
    expect(anchorRange(secondDoc, firstAnchor)).toEqual({
      from: second.length + 3, to: second.length + first.length + 3,
    });
    expect(secondScan).toHaveBeenCalledTimes(1);
  } finally {
    editor.destroy();
  }
});

it("checks fresh block comments without a text mark and rejects an answer from the previous work", async () => {
  const editor = new Editor({
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  const root = createRoot(document.createElement("div"));
  fixture.editor = editor;
  const mount = (documentId: string) => act(async () => {
    root.render(h(CommentCardHost, { documentId, session: null }));
  });
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
  const block: CommentThread = {
    ...thread(0, ids[0], first), anchor: null, place: { type: "node", nodeId: id.toUpperCase(), quote: "" },
  };
  const list = vi.mocked(listComments).mockReset().mockResolvedValue({ kind: "ok", threads: [] });
  try {
    expect(await canRemoveCommentNode(editor, id)).toBe(false);
    expect(list).not.toHaveBeenCalled();
    await mount("doc-1");
    expect(await canRemoveCommentNode(editor, id)).toBe(true);
    list.mockResolvedValueOnce({ kind: "ok", threads: [block] });
    expect(await canRemoveCommentNode(editor, id)).toBe(false);
    expect(list).toHaveBeenLastCalledWith("doc-1", expect.any(Function), { fetchImpl: expect.any(Function) });
    list.mockResolvedValueOnce({ kind: "ok", threads: [{ ...block, state: "answered" }] });
    expect(await canRemoveCommentNode(editor, id)).toBe(false);
    list.mockResolvedValueOnce({ kind: "ok", threads: [{ ...block, state: "resolved" }, thread(1, ids[1], second)] });
    expect(await canRemoveCommentNode(editor, id)).toBe(true);
    list.mockResolvedValueOnce({ kind: "unavailable" });
    expect(await canRemoveCommentNode(editor, id)).toBe(false);
    list.mockRejectedValueOnce(new Error("offline"));
    expect(await canRemoveCommentNode(editor, id)).toBe(false);
    let release!: () => void;
    list.mockImplementationOnce(() => new Promise((resolve) => {
      release = () => resolve({ kind: "ok", threads: [] });
    }));
    const pending = canRemoveCommentNode(editor, id);
    await mount("doc-2");
    release();
    expect(await pending).toBe(false);
    expect(await canRemoveCommentNode(editor, id)).toBe(true);
    expect(list).toHaveBeenLastCalledWith("doc-2", expect.any(Function), { fetchImpl: expect.any(Function) });
  } finally {
    await act(async () => root.unmount());
    fixture.editor = null;
    editor.destroy();
    list.mockReset();
  }
});

it("the card says what is missing when the server refuses an unexplained resolve (OC-40)", async () => {
  const editorHost = document.createElement("div");
  const reactHost = document.createElement("div");
  document.body.append(editorHost, reactHost);
  const editor = new Editor({
    element: editorHost, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  const root = createRoot(reactHost);
  fixture.editor = editor;
  vi.mocked(listComments).mockReset().mockResolvedValue({ kind: "ok", threads: [thread(0, ids[0], first)] });
  vi.mocked(changeThreadState).mockResolvedValueOnce("invalid");
  const button = (label: string) => [...reactHost.querySelectorAll("button")].find((b) => b.textContent === label);
  try {
    await act(async () => { root.render(h(CommentCardHost, { documentId: "doc-1", session: null })); });
    await act(async () => { expect(replaceWithStoredDocumentV4(editor.view, work)).toEqual({ ok: true }); });
    await act(async () => { await new Promise((done) => setTimeout(done, TEXT_READ_DELAY_MS + 20)); });
    await act(async () => { requestCommentCard(3); });
    expect(reactHost.querySelector("[role=status]")).toBeNull();
    await act(async () => { button(t.card.resolve)!.click(); });
    expect(changeThreadState).toHaveBeenCalledWith("thread-0", "resolve", expect.any(Function), undefined);
    expect(reactHost.querySelector("[role=status]")?.textContent).toBe(t.unexplained);
    expect(button(t.card.resolve)!.disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    fixture.editor = null;
    editor.destroy();
    vi.mocked(listComments).mockReset();
  }
});
