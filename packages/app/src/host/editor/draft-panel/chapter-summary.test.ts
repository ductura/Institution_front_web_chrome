// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Schema } from "@tiptap/pm/model";
import { expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "@/editor/schema";
import { chapterExcerpts, excerptStore } from "./chapter-summary";

const schema = new Schema({ nodes: {
  doc: { content: "block*" }, text: { group: "inline" },
  paragraph: { group: "block", content: "inline*" }, heading: { group: "block", content: "inline*" },
  citation: { group: "inline", inline: true, atom: true, attrs: { title: { default: "Skriven naslov" } } },
  table: { group: "block", atom: true },
} });
const p = (text: string) => schema.node("paragraph", null, schema.text(text));
const h = schema.node("heading");

it("reads only a chapter's own opening, skipping empty paragraphs, objects and front matter", () => {
  const doc = schema.node("doc", null, [p("Predgovor."), h, h, schema.node("table"), p("   "),
    p("Zašto baš ovdje? Sljedeća rečenica."), p("Kasnije."), h,
    schema.node("paragraph", null, [schema.text("Jedan"), schema.node("citation"), schema.text("drugi.")]), h]);
  expect(chapterExcerpts(doc)).toEqual(["", "Zašto baš ovdje?", "Jedan drugi.", ""]);
});

it("bounds an unbroken opening without splitting a surrogate pair", () => {
  const text = "🌳".repeat(200);
  expect(chapterExcerpts(schema.node("doc", null, [h, p(text)]))).toEqual(["🌳".repeat(160) + "…"]);
});

it("coalesces typing, skips unchanged openings and cancels pending reads on close", () => {
  vi.useFakeTimers();
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: "<h1>Uvod</h1><p>Prva. Druga.</p>" });
  const store = excerptStore(editor);
  const notify = vi.fn();
  const stop = store.subscribe(notify);
  try {
    editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize + 1);
    for (const letter of "Ovdje ") editor.commands.insertContent(letter);
    expect(notify).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(store.snapshot()).toEqual(["Ovdje Prva."]);
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.commands.insertContent(" Kraj.");
    vi.advanceTimersByTime(500);
    expect(notify).toHaveBeenCalledTimes(1);
    editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize + 1);
    editor.commands.insertContent("Drugdje ");
    stop();
    vi.advanceTimersByTime(500);
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {
    stop();
    editor.destroy();
    vi.useRealTimers();
  }
});
