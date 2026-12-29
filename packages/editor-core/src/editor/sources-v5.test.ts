// Canonical V5 source and citation vectors from Institution_server 1f88be3f,
// server/domain/document/golden-vectors-v5.json. Synthetic examples only.
import { createHash } from "node:crypto";
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import examples from "../document/document/sources-v5.vectors.json" with { type: "json" };
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { missingSourceFields } from "../document/document/validate-sources";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

it.each(examples.documentsV5)("preserves $name through editing, saving and reopening", ({ value, sha256 }) => {
  const validated = validateDocumentV5(value);
  if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
  const open = (doc: typeof validated.doc) => new Editor({ element: null, extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(doc) as object });
  const first = open(validated.doc);
  try {
    const saved = tiptapToCanonicalV5(first.getJSON());
    if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
    expect(saved.doc).toEqual(value);
    const jcs = canonicalizeJcs(saved.doc as unknown as JcsJsonValue);
    expect(createHash("sha256").update(jcs).digest("hex")).toBe(sha256);
    const block = value.nodes[0]!;
    const sources = value.sources.map((s, i) => i ? s : { ...s, title: "Novi naslov" });
    first.view.dispatch("children" in block
      ? first.state.tr.insertText("Tekst ", 1)
      : first.state.tr.setDocAttribute("sources", sources));
    const changed = tiptapToCanonicalV5(first.getJSON());
    if (!changed.ok) throw new Error(JSON.stringify(changed.errors));
    expect(changed.doc.sources).toEqual(sources);
    if ("children" in block)
      expect(changed.doc.nodes[0]).toMatchObject({ children: [{ type: "text", text: "Tekst " }, ...block.children] });
    else expect(changed.doc.nodes).toEqual(value.nodes);
    const reopened = open(changed.doc);
    try {
      expect(tiptapToCanonicalV5(reopened.getJSON())).toEqual(changed);
    } finally { reopened.destroy(); }
  } finally { first.destroy(); }
});

it.each([...examples.rejectedDocumentsV5, ...examples.rejectedAsV4])("rejects $name with the server's errors", ({ value, errors }) => {
  const checked = value.schemaVersion === 4 ? validateDocumentV4(value) : validateDocumentV5(value);
  expect(checked.ok ? [] : checked.errors.map(e => [e.path, e.code])).toEqual(errors);
});

it("reports missing fields without writing invented values or accepting a blank field", () => {
  const value = examples.documentsV5.find(e => e.name === "v5-sources-title-only")!.value;
  const read = validateDocumentV5(value);
  if (!read.ok) throw new Error("Missing source");
  for (const source of read.doc.sources) {
    expect(missingSourceFields(source)).toEqual(expect.arrayContaining(["authors", "year"]));
    expect(Object.keys(source).sort()).toEqual(["id", "title", "type"]);
    expect(validateDocumentV5({ ...value, sources: [{ ...source, title: " " }] }).ok).toBe(false);
  }
});
