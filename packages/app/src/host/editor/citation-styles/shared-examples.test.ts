// DAN-1680: the sheet and the server exports (ductura/Institution_server) format citations with two copies of the
// code. The files below are the same bytes in both repos; whoever changes one changes the other.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import type { CanonicalDocumentV4, CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { validateDocumentV4 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { referencesOf } from "../../teacher/submissions/v4-view/references";
import { footnoteList } from "../bibliography/student/footnote-list";
import { styledLiterature } from "../bibliography/student/styled-entries";
import { citationLabels } from "../sources-mention/citation-labels";
import { institutionStyleOf } from "./use-institution-style";
import { styleOf } from "../../teacher/submissions/work-style";
import { FOOTNOTE_STYLE_ID, SERVER_STYLE_IDS } from "./catalog";

const ROOT = new URL("../../../../../../config/", import.meta.url);
const SHARED: Readonly<Record<string, string>> = {
  "citation-examples/harvard-iso690.json": "eaed3ac2778f238f4c69a44968f58ca51444aade2ae638979b9cfb98f7099e9f",
  "citation-examples/examples.json": "088c66477de2926c9b07394f9405311c1884a5038509a31184ac59d81be3ada3",
  "faculties/fpzg/citation.json": "8a9378a020a7af2d532a54295d0ecab66e9a872d35ea873751a3d84166ff1ae8",
  "../src/domain/citation/order.json": "af05b2304b0bef84080ac514eba7abcf27523a451332acb0be295741584a7b6a",
  "citation-styles/apa.json": "6ed2ebf52e8a46fea1a14501ffc5bbc4c87fe7ee134db04cfa736a7f06cf0428",
  "citation-styles/chicago.json": "fea6015abf3071d0871ccb928ca1ff7643844aa4cfa3bf036a1cfb979b2a16ac",
  "citation-styles/ieee.json": "f310ef55fecab8fe32aa49d54bce9544455c49d1fb1ee8744a401a3d05b53457",
  "citation-styles/vancouver.json": "67c6cebab4f053dbe077bc315ac9eab1570278392032d737590234470abe54be",
};

type Printed = { readonly citations: readonly { readonly text: string; readonly footnote: boolean }[]; readonly entries: readonly string[] };
type Example = { readonly name: string; readonly document: CanonicalDocumentV4 | CanonicalDocumentV5; readonly expected: Readonly<Record<string, Printed>> };
const { cases: original } = JSON.parse(readFileSync(new URL("citation-examples/examples.json", ROOT), "utf8")) as { readonly cases: readonly Example[] };

// The server keeps this separate file alongside its export test, leaving the shared fixtures unchanged.
const extra: Record<string, Record<string, Printed>> = JSON.parse(readFileSync(new URL("citation-examples/harvard-iso690.json", ROOT), "utf8"));
const cases = original.map((item) => ({ ...item, expected: { ...item.expected, ...extra[item.name] } }));

// ED-POB-38: the editor reads and keeps a citation inside a footnote. The teacher's view shows it as the server prints
// it; the student's own list does not count it yet, and no command of the editor writes one.
const IN_FOOTNOTE = "navod unutar fusnote";
const schema = getSchema(createEditorExtensionsV5());

describe("shared citation examples", () => {
  it.each(Object.entries(SHARED))("%s is the file of the server, byte for byte", (file, sha256) => {
    expect(createHash("sha256").update(readFileSync(new URL(file, ROOT))).digest("hex")).toBe(sha256);
  });

  it("pairs the two new styles with every original case by name", () => {
    expect(Object.keys(extra).sort()).toEqual(original.map((item) => item.name).sort());
    for (const item of original) expect(Object.keys(extra[item.name]!).sort()).toEqual(["harvard", "iso690"]);
  });

  it("has one example with a citation inside a footnote, and the editor gives it back as it came", () => {
    expect(cases.filter((item) => JSON.stringify(item.document).includes('"content"')).map((item) => item.name)).toEqual([IN_FOOTNOTE]);
    const { document } = cases.find((item) => item.name === IN_FOOTNOTE)!;
    expect(validateDocumentV4(document)).toEqual({ ok: true, doc: document });
    const node = schema.nodeFromJSON(canonicalToTiptapV5(document as CanonicalDocumentV5));
    const back = tiptapToCanonicalV5(node.toJSON());
    expect(back.ok && back.doc.nodes).toEqual(document.nodes);
  });

  describe("a citation inside a footnote, in the teacher's view", () => {
    const { document, expected } = cases.find((item) => item.name === IN_FOOTNOTE)!;
    it.each(SERVER_STYLE_IDS)("%s", (id) => {
      const teacher = styleOf(id);
      if (teacher.kind === "failed") throw new Error(id);
      const { citations, entries } = expected[id]!;
      const [inside, ...rest] = citations.map((citation) => citation.text);
      const submitted = referencesOf(document, teacher.style);
      const note = `Usporedi ${inside}i dalje.`;
      expect(submitted.literature).toEqual(entries);
      if (id === FOOTNOTE_STYLE_ID) expect(submitted.footnotes).toEqual([note, ...rest.map((text, i) => (i === 1 ? [text, "Obična bilješka."] : [text])).flat()]);
      else {
        expect(submitted.footnotes).toEqual([note, "Obična bilješka."]);
        expect([...submitted.citations.values()].sort()).toEqual([inside, ...rest].sort());
      }
    });
  });

  // The styles come from the two readers of the server's answer: the student's sheet and the teacher's view.
  describe.each(cases.filter((item) => item.name !== IN_FOOTNOTE))("$name", ({ document, expected }) => {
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
