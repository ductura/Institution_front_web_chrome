// @vitest-environment jsdom
// Sample workspace.js `renderLeft` (`linked`): the chapter row counts the open comments on its text. Invented texts only.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createTextAnchor } from "../../../../../editor-core/src/document/collaboration/index.ts";
import { createEditorExtensionsV3, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import type { Comment, Place } from "../comments/model";
import type { PanelSnapshot } from "../comments/student-feed";
import { openCommentsByHeading } from "./chapter-comments";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const node = (type: string, n: number, text: string, level?: number) => ({ type, attrs: { [NODE_ID_ATTRIBUTE]: id(n), ...(level ? { level } : {}) }, content: [{ type: "text", text }] });
const texts: Record<string, string> = { [id(3)]: "Vrtovi hlade ulice.", [id(5)]: "Mjerili smo dva ljeta." };

const base = { role: "teacher", kind: "q", also: [], resolved: false, confirmed: null, round: 1, ts: 1, replies: [], template: null, text: "Pojasni." } as const;
// The place's quote says which paragraph it stands in; the snapshot's anchorOf finds it there.
const on = (cid: string, n: number, quote: string, extra: Partial<Comment> = {}): Comment =>
  ({ ...base, id: cid, place: { from: n, to: n + quote.length, quote, lost: false }, ...extra }) as Comment;

function snapshotOf(comments: Comment[]): PanelSnapshot {
  return {
    key: "k", refresh: () => {}, onSessionEnd: () => {},
    load: { kind: "ready", comments, round: 1, templates: [] },
    anchorOf: (place: Place) => {
      const nodeId = Object.keys(texts).find((k) => texts[k]!.includes(place.quote));
      if (!nodeId) return null;
      const start = texts[nodeId]!.indexOf(place.quote);
      return createTextAnchor({ nodeId, nodeText: texts[nodeId]!, start, end: start + place.quote.length } as never);
    },
  } as PanelSnapshot;
}

describe("open comments per chapter row", () => {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [
    node("paragraph", 1, "Prije."), node("heading", 2, "Uvod", 2), node("paragraph", 3, texts[id(3)]!), node("heading", 4, "Metoda", 2), node("paragraph", 5, texts[id(5)]!),
  ] } });
  const doc = editor.state.doc;

  it("counts each open comment under the heading its passage lies below", () => {
    const counts = openCommentsByHeading(doc, snapshotOf([
      on("a", 1, "hlade"), on("b", 1, "Vrtovi"), on("c", 1, "dva ljeta"),
    ]));
    expect(counts.get(id(2))).toBe(2);
    expect(counts.get(id(4))).toBe(1);
  });

  it("leaves out settled, general and lost comments and those not found in the text", () => {
    const counts = openCommentsByHeading(doc, snapshotOf([
      on("a", 1, "hlade", { resolved: true }),
      on("b", 1, "Vrtovi", { general: true } as Partial<Comment>),
      { ...on("c", 1, "dva ljeta"), place: { from: 0, to: 0, quote: "dva ljeta", lost: true } },
      on("d", 1, "nema ga u tekstu"),
    ]));
    expect(counts.size).toBe(0);
  });

  it("counts nothing before the list is read", () => {
    expect(openCommentsByHeading(doc, null).size).toBe(0);
    expect(openCommentsByHeading(doc, { ...snapshotOf([on("a", 1, "hlade")]), load: { kind: "loading" } }).size).toBe(0);
  });
});
