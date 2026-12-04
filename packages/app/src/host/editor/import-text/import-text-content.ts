import type { TextImport } from "../../../../../../src/components/editor/import/text-import.ts";

/** ED-CIJELI: pasted paragraphs as editor content (schema v4), every text run carrying the `imported` mark. */
export const importTextContent = (result: TextImport) => result.paragraphs.map((text) => ({
  type: "paragraph",
  content: [{ type: "text", text, marks: [{ type: "imported" }] }],
}));
