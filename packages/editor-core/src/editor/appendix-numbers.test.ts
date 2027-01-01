// ED-POB-130: appendices are lettered as the server's export letters them. Invented text only.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import type { VersionedDocument } from "../document/document";

import { appendixLetter, chaptersWithAppendices } from "./appendix-numbers";
import { crossReferenceTargets } from "./cross-references";
import { createEditorExtensionsV5 } from "./schema";

const heading = (id: string, level: 1 | 2 | 3, appendix?: true) => ({ type: "heading", id, level, children: [{ text: id }], ...(appendix && { appendix }) });
const numbers = (...nodes: ReturnType<typeof heading>[]) =>
  chaptersWithAppendices({ schemaVersion: 5, nodes } as unknown as VersionedDocument).map((c) => c.number);

describe("ED-POB-130: numbering of appendices", () => {
  it("letters appendices and what is under them, and does not count them as chapters", () => {
    expect(numbers(heading("a", 1), heading("b", 1, true), heading("c", 2), heading("d", 3), heading("e", 2), heading("f", 1, true), heading("g", 1)))
      .toEqual(["1", "Prilog A", "A.1", "A.1.1", "A.2", "Prilog B", "2"]);
  });

  it("is the plain numbering without an appendix", () => {
    expect(numbers(heading("a", 1), heading("b", 2))).toEqual(["1", "1.1"]);
  });

  it("goes on past Z as the columns of a sheet", () => {
    expect([1, 26, 27, 52].map(appendixLetter)).toEqual(["A", "Z", "AA", "AZ"]);
  });

  it("is referred to as \"Prilog A\", not as a chapter", () => {
    const attrs = (n: number, level: number, appendix?: true) => ({ nodeId: `cccccccc-cccc-4ccc-8ccc-00000000000${n}`, level, appendix });
    const editor = new Editor({ extensions: createEditorExtensionsV5(), content: { type: "doc", content: [
      { type: "heading", attrs: attrs(1, 1), content: [{ type: "text", text: "Uvod" }] },
      { type: "heading", attrs: attrs(2, 1, true), content: [{ type: "text", text: "Upitnik" }] },
      { type: "heading", attrs: attrs(3, 2), content: [{ type: "text", text: "Pitanja" }] },
    ] } });
    expect(crossReferenceTargets(editor.state.doc).map((t) => t.text)).toEqual(["poglavlje 1", "Prilog A", "poglavlje A.1"]);
    editor.destroy();
  });
});
