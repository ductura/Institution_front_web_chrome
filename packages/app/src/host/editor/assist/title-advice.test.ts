import { describe, expect, it } from "vitest";

import { helpDocumentOf } from "../left/chapter-help";
import { wholeNotes } from "./advice";
import { assistHr as t } from "./messages.hr";

const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const body = "Lokalni proračuni i porezni prihodi općina rastu svake godine. ".repeat(30);

function notesFor(title: string) {
  const doc = { type: "doc", content: [heading(1, title), heading(2, "Javne financije"), paragraph(body)] };
  const before = JSON.stringify(doc);
  const help = helpDocumentOf(doc);
  const notes = wholeNotes({ chapters: help.chapters, thesis: "", roles: {}, title: help.title });
  expect(JSON.stringify(doc)).toBe(before);
  return notes.map((n) => n.text);
}

describe("advice whether the title matches the content", () => {
  it("advises when no key word of the title appears in the chapters", () => {
    expect(notesFor("Romantizam u hrvatskoj poeziji")).toContain(t.whole.titleMismatch);
  });

  it("stays silent when a key word appears in another form", () => {
    expect(notesFor("Proračun jedinica samouprave")).not.toContain(t.whole.titleMismatch);
  });
});
