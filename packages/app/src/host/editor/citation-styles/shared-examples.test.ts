// DAN-1680: the sheet and the server exports (ductura/Institution_server) format citations with two copies of the
// code. The files below are the same bytes in both repos; whoever changes one changes the other.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import type { CanonicalDocumentV4, CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { validateDocumentV4 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { canonicalToTiptapV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { referencesOf } from "../../teacher/submissions/v4-view/references";
import { footnoteList } from "../bibliography/student/footnote-list";
import { styledLiterature } from "../bibliography/student/styled-entries";
import { citationLabels } from "../sources-mention/citation-labels";
import { institutionStyleOf } from "./use-institution-style";
import { styleOf } from "../../teacher/submissions/work-style";
import { FOOTNOTE_STYLE_ID, SERVER_STYLE_IDS } from "./catalog";

const ROOT = new URL("../../../../../../config/", import.meta.url);
const SHARED: Readonly<Record<string, string>> = {
  "citation-examples/examples.json": "43b714f9366dfad3542d00f3e0b04e68dd91fc04e55beaccb72f44ad2c741252",
  "faculties/fpzg/citation.json": "8a9378a020a7af2d532a54295d0ecab66e9a872d35ea873751a3d84166ff1ae8",
  "../src/domain/citation/order.json": "d9b5984cbef21d024751b34a6ff94829a2bb54cf59d778bc5df8e59e3410690d",
  "citation-styles/apa.json": "6ed2ebf52e8a46fea1a14501ffc5bbc4c87fe7ee134db04cfa736a7f06cf0428",
  "citation-styles/chicago.json": "fea6015abf3071d0871ccb928ca1ff7643844aa4cfa3bf036a1cfb979b2a16ac",
  "citation-styles/ieee.json": "f310ef55fecab8fe32aa49d54bce9544455c49d1fb1ee8744a401a3d05b53457",
  "citation-styles/vancouver.json": "67c6cebab4f053dbe077bc315ac9eab1570278392032d737590234470abe54be",
};

type Printed = { readonly citations: readonly { readonly text: string; readonly footnote: boolean }[]; readonly entries: readonly string[] };
type Example = { readonly name: string; readonly document: CanonicalDocumentV4 | CanonicalDocumentV5; readonly expected: Readonly<Record<string, Printed>> };
const { cases } = JSON.parse(readFileSync(new URL("citation-examples/examples.json", ROOT), "utf8")) as { readonly cases: readonly Example[] };

// The editor has no citation inside a footnote (its footnote is plain text), so no student can write this one.
const NOT_IN_EDITOR = "navod unutar fusnote";
const schema = getSchema(createEditorExtensionsV5());

describe("shared citation examples", () => {
  it.each(Object.entries(SHARED))("%s is the file of the server, byte for byte", (file, sha256) => {
    expect(createHash("sha256").update(readFileSync(new URL(file, ROOT))).digest("hex")).toBe(sha256);
  });

  // Both fail when the editor learns to hold such a citation: then the example belongs below, with the others.
  it("leaves out only the example the editor cannot hold", () => {
    expect(cases.filter((item) => JSON.stringify(item.document).includes('"content"')).map((item) => item.name)).toEqual([NOT_IN_EDITOR]);
    const footnote = schema.nodes.footnote!;
    expect(footnote.isLeaf).toBe(true);
    expect(Object.keys(footnote.spec.attrs ?? {})).toEqual(["text"]);
  });

  it("and the document check of the app refuses that example", () => {
    const { document } = cases.find((item) => item.name === NOT_IN_EDITOR)!;
    const outcome = validateDocumentV4(document);
    expect(outcome.ok).toBe(false);
    expect(JSON.stringify(outcome)).toContain("UNKNOWN_FIELD");
  });

  // The styles come from the two readers of the server's answer: the student's sheet and the teacher's view.
  describe.each(cases.filter((item) => item.name !== NOT_IN_EDITOR))("$name", ({ document, expected }) => {
    it.each(SERVER_STYLE_IDS)("%s", (id) => {
      const student = institutionStyleOf(id);
      const teacher = styleOf(id);
      if (student.kind === "error" || teacher.kind === "failed") throw new Error(id);
      const { citations, entries } = expected[id]!;
      const texts = citations.map((citation) => citation.text);
      const node = schema.nodeFromJSON(canonicalToTiptapV5(document as CanonicalDocumentV5));
      const submitted = referencesOf(document, teacher.style);

      expect(styledLiterature(node.toJSON(), student.style).entries.map((entry) => entry.text)).toEqual(entries);
      expect(submitted.literature).toEqual(entries);
      if (id !== FOOTNOTE_STYLE_ID) {
        expect(citationLabels(node, student.style).map((label) => label.text)).toEqual(texts);
        expect([...submitted.citations.values()]).toEqual(texts);
        return;
      }
      const list = footnoteList(node.toJSON(), student.style);
      expect(list.kind === "notes" && list.notes.map((note) => note.text)).toEqual(texts);
      expect(submitted.footnotes).toEqual(texts);
    });
  });
});
