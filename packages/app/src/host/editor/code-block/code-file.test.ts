// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { revisionZeroDocumentV4 } from "@/domain/document/revision-zero";
import { canonicalToTiptapV4, createEditorExtensionsV4, EvidenceRecorder, NO_OBSERVATION, recordWithSource, sourceOfChange } from "@/editor";
import { CODE_FILE_BYTES, codeLines, codeSlice, importCodeBlock } from "./code-file";

const decode = (text: string) => codeLines(new TextEncoder().encode(text).buffer);

describe("local code files", () => {
  it("keeps the selected lines, tabs and indentation, without a phantom final line", () => {
    const lines = decode("\ufeffskip\r\n\tlet a = 1;\r  let b = a;\nlast\n")!;
    expect(lines).toEqual(["skip", "\tlet a = 1;", "  let b = a;", "last"]);
    expect(codeSlice(lines, 2, 3, null, "javascript")).toMatchObject({
      text: "\tlet a = 1;\n  let b = a;", caption: "Uvoz iz datoteke, retci 2–3",
    });
    expect(codeSlice(lines, 2, 2, "mlin.js", null)).toMatchObject({ caption: "mlin.js – Uvoz iz datoteke, redak 2" });
  });

  it("refuses malformed UTF-8, binary or direction controls and oversized input", () => {
    expect(codeLines(new Uint8Array([0xc3, 0x28]).buffer)).toBeNull();
    expect(decode("a\0b")).toBeNull();
    expect(decode("a\u202eb")).toBeNull();
    expect(codeLines(new ArrayBuffer(CODE_FILE_BYTES + 1))).toBeNull();
  });

  it("refuses bad ranges, empty selections and invalid captions without truncating", () => {
    for (const [from, to] of [[0, 1], [1, 3], [2, 1], [1.5, 2], [1, NaN], [2, 2]] as const) {
      expect(codeSlice(["a", "  "], from, to, null, null)).toHaveProperty("error");
    }
    for (const name of ["folder/a.js", "a\u202eb", "a".repeat(300)]) {
      expect(codeSlice(["a"], 1, 1, name, null)).toHaveProperty("error");
    }
    expect(codeSlice(Array<string>(401).fill("a"), 1, 401, null, null)).toHaveProperty("error");
    expect(codeSlice(["a".repeat(20001)], 1, 1, null, null)).toHaveProperty("error");
  });

  it("reports a refused import when a transaction filter prevents the insertion", () => {
    const editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(""),
      content: canonicalToTiptapV4(revisionZeroDocumentV4()) });
    try {
      let refused = false;
      editor.registerPlugin(new Plugin({
        filterTransaction(tr) {
          if (tr.docChanged) refused = true;
          return !tr.docChanged;
        },
      }));
      const before = editor.state.doc;
      const slice = codeSlice(["let sample = 1;"], 1, 1, null, "javascript");
      if ("error" in slice) throw new Error(slice.error);
      expect(importCodeBlock(editor, slice.content)).toBe(false);
      expect(refused).toBe(true);
      expect(editor.state.doc.eq(before)).toBe(true);
    } finally { editor.destroy(); }
  });

  it("records only the chosen text as one ordinary file import without a Studio receipt", async () => {
    const editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(""),
      content: canonicalToTiptapV4(revisionZeroDocumentV4()) });
    try {
      // jsdom has no SubtleCrypto. Exercise the real segment digest with Node Web Crypto.
      vi.stubGlobal("crypto", webcrypto);
      const recorder = new EvidenceRecorder(undefined, 4);
      const kinds: (string | null)[] = [];
      editor.on("transaction", ({ transaction, appendedTransactions }) => {
        const all = [transaction, ...appendedTransactions];
        if (recordWithSource(recorder, all, NO_OBSERVATION, 0) !== null) kinds.push(originOfChange(all, sourceOfChange(all, NO_OBSERVATION)));
      });
      const slice = codeSlice(["omitted", "<b>Primjer</b>", "omitted"], 2, 2, null, "html");
      if ("error" in slice) throw new Error(slice.error);
      expect(importCodeBlock(editor, slice.content)).toBe(true);
      recorder.close();
      const result = await recorder.takeSegment({
        documentId: "rad", sessionId: "sesija", segmentId: "odsjecak", evidenceProfileId: "standard-v1", sequenceFrom: 1, predecessorSegmentHash: null,
      });
      expect(kinds).toEqual(["imported_file"]);
      expect(result?.segment.events).toHaveLength(1);
      const event = result!.segment.events[0]!;
      expect(event.source).toBe("unattributed");
      expect(event).not.toHaveProperty("importId");
      const steps = JSON.stringify(event.steps);
      expect(steps).toContain('"imported"');
      expect(steps).toContain(slice.text);
      expect(steps).not.toContain("omitted");
      expect(editor.view.dom.querySelector("code b")).toBeNull();
    } finally { vi.unstubAllGlobals(); editor.destroy(); }
  });
});
