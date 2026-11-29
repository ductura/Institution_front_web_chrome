// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { validateDocumentV4, type CanonicalDocumentV3, type CanonicalDocumentV4 } from "../document/document";
import { FIXTURE_V4, nid } from "../document/document/fixture-v4";
import { revisionZeroDocumentV3, revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { verifyDocumentSnapshotV4 } from "../document/document/snapshot";
import { canonicalizeJcs } from "../document/forensics/jcs";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { replaceWithStoredDocumentV3, replaceWithStoredDocumentV4 } from "./identity";
import { canonicalToTiptapV3 } from "./interop-v3";
import { canonicalToTiptapV4, tiptapToCanonicalV4 } from "./interop-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "./schema";
import { storableDocumentV4 } from "./storable-text";

/**
 * KR-V4-WEB part 1: a stored v4 document enters the v4 sheet whole (ids of
 * the box and its paragraphs, sources and cover included) and is never
 * repaired; its text is made storable before it is journalled. No work is
 * opened as v4 yet, so nothing here is reachable from a student's work.
 * Invented text and ids only.
 */

const SOURCE = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "book", title: "Izmišljeni izvor", year: 2020,
  authors: [{ kind: "person", family: "Prezime", given: "Ime" }], place: "Zagreb", publisher: "Nakladnik",
} as const;

const BOX = nid("cccccccc-0000-4000-8000-000000000001");
const IN_BOX = nid("cccccccc-0000-4000-8000-000000000002");
const CODE = nid("cccccccc-0000-4000-8000-000000000003");
const PARA = nid("cccccccc-0000-4000-8000-000000000004");
const HEAD = nid("cccccccc-0000-4000-8000-000000000005");

/** A small v4 document with a source, a footnote, a box and a code block. */
const STORED = {
  schemaVersion: 4,
  sources: [SOURCE],
  cover: { study: "Izmišljeni studij" },
  nodes: [
    { type: "heading", id: HEAD, level: 1, children: [{ type: "text", text: "Naslov", marks: [] }] },
    {
      type: "paragraph", id: PARA,
      children: [
        { type: "text", text: "Uvod", marks: [] },
        { type: "citation", sourceId: SOURCE.id, locator: "str. 7" },
        { type: "footnote", text: "Izmišljena bilješka." },
      ],
    },
    { type: "box", id: BOX, kind: "definition", children: [{ type: "paragraph", id: IN_BOX, children: [{ type: "text", text: "Definicija", marks: [] }] }] },
    { type: "codeBlock", id: CODE, children: [{ type: "text", text: "x = 1", marks: [] }] },
  ],
} as unknown as CanonicalDocumentV4;

const editors: Editor[] = [];
afterEach(() => { for (const editor of editors.splice(0)) editor.destroy(); });

function sheetV4() {
  const editor = new Editor({
    element: null,
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: canonicalToTiptapV4(revisionZeroDocumentV4()),
  });
  editors.push(editor);
  return editor;
}

function sheetV3() {
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV3(), content: canonicalToTiptapV3(revisionZeroDocumentV3()),
  });
  editors.push(editor);
  return editor;
}

describe("replaceWithStoredDocumentV4", () => {
  it("is a valid fixture to start from", () => {
    expect(validateDocumentV4(STORED)).toEqual({ ok: true, doc: STORED });
  });

  it("loads the nodes, the sources and the cover, keeping every id (box and its paragraph included)", () => {
    const editor = sheetV4();
    expect(replaceWithStoredDocumentV4(editor.view, STORED)).toEqual({ ok: true });
    expect(tiptapToCanonicalV4(editor.getJSON())).toEqual({ ok: true, doc: STORED });
    // Not an edit: nothing to undo.
    expect(editor.can().undo()).toBe(false);
  });

  it("loads the whole v4 fixture back to the same document", () => {
    const editor = sheetV4();
    expect(replaceWithStoredDocumentV4(editor.view, FIXTURE_V4)).toEqual({ ok: true });
    expect(tiptapToCanonicalV4(editor.getJSON())).toEqual({ ok: true, doc: FIXTURE_V4 });
  });

  it("replaces a cover with none when the stored document has no cover", () => {
    const editor = sheetV4();
    replaceWithStoredDocumentV4(editor.view, STORED);
    expect(replaceWithStoredDocumentV4(editor.view, revisionZeroDocumentV4())).toEqual({ ok: true });
    expect(editor.getJSON().attrs).toMatchObject({ sources: [], cover: null });
    expect(tiptapToCanonicalV4(editor.getJSON())).toEqual({ ok: true, doc: revisionZeroDocumentV4() });
  });

  it("refuses a v3 document and an invalid v4 one, leaving the sheet as it was", () => {
    const editor = sheetV4();
    replaceWithStoredDocumentV4(editor.view, STORED);
    const before = editor.getJSON();
    const v3 = replaceWithStoredDocumentV4(editor.view, revisionZeroDocumentV3() as unknown as CanonicalDocumentV4);
    expect(v3).toMatchObject({ ok: false, errors: expect.arrayContaining([{ path: "$.schemaVersion", code: "SCHEMA_VERSION_INVALID" }]) });
    // The paragraph in the box repeats the id of a block outside it.
    const repeated = {
      ...STORED,
      nodes: [STORED.nodes[0]!, { type: "box", id: BOX, kind: "definition", children: [{ type: "paragraph", id: HEAD, children: [] }] }],
    } as unknown as CanonicalDocumentV4;
    expect(replaceWithStoredDocumentV4(editor.view, repeated).ok).toBe(false);
    expect(editor.getJSON()).toEqual(before);
  });

  it("leaves the v3 entry as it was: a v4 document is still refused there", () => {
    const editor = sheetV3();
    const before = editor.getJSON();
    const refused = replaceWithStoredDocumentV3(editor.view, revisionZeroDocumentV4() as unknown as CanonicalDocumentV3);
    expect(refused.ok).toBe(false);
    expect(editor.getJSON()).toEqual(before);
  });
});

describe("storableDocumentV4", () => {
  const lone = String.fromCharCode(0xd800);
  const nul = String.fromCodePoint(0);

  /** STORED with a lone surrogate or NUL in every kind of text block. */
  function unstorable(): CanonicalDocumentV4 {
    return {
      ...STORED,
      nodes: [
        { type: "heading", id: HEAD, level: 1, children: [{ type: "text", text: `Nas${nul}lov`, marks: [] }] },
        {
          type: "paragraph", id: PARA,
          children: [
            { type: "text", text: `Uv${lone}od`, marks: [] },
            { type: "citation", sourceId: SOURCE.id, locator: "str. 7" },
            { type: "footnote", text: `Bil${lone}ješka` },
          ],
        },
        { type: "box", id: BOX, kind: "definition", children: [{ type: "paragraph", id: IN_BOX, children: [{ type: "text", text: nul, marks: [] }] }] },
        { type: "codeBlock", id: CODE, children: [{ type: "text", text: `x = ${lone}1`, marks: [] }] },
      ],
    } as unknown as CanonicalDocumentV4;
  }

  it("returns the same document when every text is storable", () => {
    expect(storableDocumentV4(STORED)).toBe(STORED);
    expect(storableDocumentV4(FIXTURE_V4)).toBe(FIXTURE_V4);
  });

  it("a non-storable v4 document is refused at the boundary as it is, its storable copy is not", () => {
    const raw = unstorable();
    // The validator takes the text runs as they are (it never repairs) and
    // refuses only the footnote; JCS (B-8) refuses the lone surrogate.
    const validated = validateDocumentV4(raw);
    expect(validated.ok ? [] : validated.errors.map((error) => error.code)).toEqual(["FOOTNOTE_TEXT_INVALID"]);
    expect(() => canonicalizeJcs(raw)).toThrow(/lone surrogate/);
    expect(() => canonicalizeJcs(storableDocumentV4(raw))).not.toThrow();
    // NUL alone (refused by PostgreSQL jsonb, not by JCS) is removed as well.
    const onlyNul = { ...STORED, nodes: [raw.nodes[2]!] } as CanonicalDocumentV4;
    expect(canonicalizeJcs(storableDocumentV4(onlyNul))).not.toContain("\\u0000");
    expect(canonicalizeJcs(onlyNul)).toContain("\\u0000");
  });

  it("makes every text run and footnote storable, keeping ids, sources and cover", () => {
    const raw = unstorable();
    const stored = storableDocumentV4(raw);
    expect(stored).not.toBe(raw);
    expect(stored).toEqual({
      ...STORED,
      nodes: [
        { type: "heading", id: HEAD, level: 1, children: [{ type: "text", text: "Naslov", marks: [] }] },
        {
          type: "paragraph", id: PARA,
          children: [
            { type: "text", text: "Uv�od", marks: [] },
            { type: "citation", sourceId: SOURCE.id, locator: "str. 7" },
            { type: "footnote", text: "Bil�ješka" },
          ],
        },
        // A run that held only NUL is dropped: the paragraph in the box is empty.
        { type: "box", id: BOX, kind: "definition", children: [{ type: "paragraph", id: IN_BOX, children: [] }] },
        { type: "codeBlock", id: CODE, children: [{ type: "text", text: "x = �1", marks: [] }] },
      ],
    });
    // The input is never mutated.
    expect(raw.nodes[0]).toEqual({ type: "heading", id: HEAD, level: 1, children: [{ type: "text", text: `Nas${nul}lov`, marks: [] }] });
  });

  it("round-trips: the storable copy is a valid v4 snapshot and a v4 sheet gives it back", async () => {
    const stored = storableDocumentV4(unstorable());
    expect(validateDocumentV4(stored)).toEqual({ ok: true, doc: stored });
    const bytes = new TextEncoder().encode(canonicalizeJcs(stored));
    const snapshot = await verifyDocumentSnapshotV4(bytes);
    expect(snapshot).toMatchObject({ ok: true, document: stored });
    const editor = sheetV4();
    expect(replaceWithStoredDocumentV4(editor.view, stored)).toEqual({ ok: true });
    expect(tiptapToCanonicalV4(editor.getJSON())).toEqual({ ok: true, doc: stored });
  });
});
