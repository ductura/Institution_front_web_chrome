// @vitest-environment jsdom
// Stepping through the changes since the last send goes forward and backward from the caret, and wraps round.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";

const baseline = vi.hoisted(() => ({ texts: [] as string[] }));
vi.mock("@/client/time-machine", () => ({
  readTimeMachineVersions: async () => ({ kind: "ready", versions: [{ kind: "submission", revision: 1, savedMinute: "2026-12-05T11:20:00.000Z" }] }),
  readTimeMachineVersion: async () => ({ kind: "ready", document: "{}" }),
}));
vi.mock("@/domain/document", async (original) => ({
  ...(await original<object>()),
  validateDocumentV4: () => ({ ok: false }),
  validateVersionedDocument: () => ({ ok: true, doc: { schemaVersion: 3 } }),
}));
vi.mock("../../../../../editor-core/src/editor/interop-v3", () => ({
  canonicalToTiptapV3: () => ({
    type: "doc", content: baseline.texts.map((text, i) => ({
      type: "paragraph", attrs: { nodeId: `00000000-0000-4000-8000-00000000010${i}` }, content: [{ type: "text", text }],
    })),
  }),
}));

import { goToNextSubmittedChange } from "./next-submitted-change";

const made: Editor[] = [];
afterEach(() => { while (made.length) made.pop()!.destroy(); });

function editorWith(texts: string[]) {
  const element = document.createElement("div");
  document.body.append(element);
  const e = new Editor({
    element, extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: texts.map((text, i) => ({
      type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: `00000000-0000-4000-8000-00000000020${i}` }, content: [{ type: "text", text }] })) },
  });
  made.push(e);
  return e;
}

describe("stepping through the changes since the last send", () => {
  it("goes forward, backward and wraps round", async () => {
    baseline.texts = ["Prvi odlomak.", "Drugi odlomak.", "Treći odlomak."];
    const e = editorWith(["Prvi izmijenjen.", "Drugi odlomak.", "Treći izmijenjen."]);
    e.commands.setTextSelection(1);
    expect(await goToNextSubmittedChange(e, "d", 1)).toBe("Promjena 2 od 2");
    expect(await goToNextSubmittedChange(e, "d", 1)).toBe("Promjena 1 od 2");
    expect(await goToNextSubmittedChange(e, "d", -1)).toBe("Promjena 2 od 2");
    expect(await goToNextSubmittedChange(e, "d", -1)).toBe("Promjena 1 od 2");
  });
});
