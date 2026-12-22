// PASTE-IZVOR: the source of a paste, from the clipboard to the segment bytes. Invented texts and ids only.
import { createHash } from "node:crypto";

import { Editor } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";

import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { EvidenceRecorder } from "./capture";
import { DUCTURA_CLIPBOARD_TYPE, markDucturaCopy, pasteClaimOf, type PasteClaim } from "./paste-claim";
import { createEditorExtensions } from "./schema";
import { NO_OBSERVATION, recordWithSource, SourceObserver } from "./source";

const DOC = "11111111-1111-4111-8111-111111111111";
const clipboard = (values: Record<string, string>) => ({ getData: (type: string) => values[type] ?? "" }) as DataTransfer;

describe("pasteClaimOf", () => {
  const html = (text: string) => pasteClaimOf(clipboard({ "text/plain": "x", "text/html": text }));
  const external = (kind: string) => ({ kind: "external", external: kind });

  it("names a Ductura document by the editor's own record, before the HTML", () => {
    expect(pasteClaimOf(clipboard({ [DUCTURA_CLIPBOARD_TYPE]: DOC, "text/html": "<p class=MsoNormal style='mso-x:1'>a</p>" })))
      .toEqual({ kind: "ductura-document", refId: DOC });
  });

  it.each(["not-a-uuid", DOC.toUpperCase().replace("1111-4", "AAAA-4"), `${DOC} `, "https://example.invalid/rad"])(
    "ignores a record that is no document id (%s)", (value) => {
      expect(pasteClaimOf(clipboard({ [DUCTURA_CLIPBOARD_TYPE]: value, "text/plain": "a" }))).toEqual(external("other"));
    });

  it("reads a word processor, the web and plain text", () => {
    expect(html('<html xmlns:w="urn:schemas-microsoft-com:office:word"><p>a</p></html>')).toEqual(external("word"));
    expect(html("<meta name=ProgId content=Word.Document><p>a</p>")).toEqual(external("word"));
    expect(html('<p style="margin:0;mso-fareast-language:HR">a</p>')).toEqual(external("word"));
    expect(html('<meta name="generator" content="LibreOffice 7.6"/><p>a</p>')).toEqual(external("word"));
    // Text that only talks about these traces is a web page.
    expect(html("<p>stil mso-list i urn:other</p>")).toEqual(external("web"));
    expect(html('<meta name="generator" content="Ogledni CMS"><p>a</p>')).toEqual(external("web"));
    expect(pasteClaimOf(clipboard({ "text/plain": "a" }))).toEqual(external("other"));
    expect(pasteClaimOf(null)).toBeUndefined();
  });
});

describe("markDucturaCopy", () => {
  const event = (handled: boolean, setData = vi.fn()) =>
    ({ defaultPrevented: handled, clipboardData: { setData } }) as unknown as ClipboardEvent;

  it("adds only the document id to a copy the editor wrote", () => {
    const setData = vi.fn();
    markDucturaCopy(event(true, setData), DOC);
    expect(setData.mock.calls).toEqual([[DUCTURA_CLIPBOARD_TYPE, DOC]]);
  });

  it("writes nothing into a copy the editor left alone, or for an id that is no UUID", () => {
    const setData = vi.fn();
    markDucturaCopy(event(false, setData), DOC);
    markDucturaCopy(event(true, setData), "demo");
    expect(setData).not.toHaveBeenCalled();
  });
});

/** The pasted event of a segment built from one paste of `pasted` after "Uvod ". */
async function pasted(claim: PasteClaim | undefined, value = "zalijepljeni ogledni tekst") {
  const editor = new Editor({
    element: null,
    extensions: createEditorExtensions(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa" }, content: [{ type: "text", text: "Uvod " }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder();
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    recordWithSource(recorder, all, { ...NO_OBSERVATION, clipboard: "paste", ...(claim && { pasted: claim }) }, 1_000);
  });
  editor.view.dispatch(editor.state.tr.insertText(value, 6).setMeta("uiEvent", "paste"));
  recorder.close();
  const built = await recorder.takeSegment({
    documentId: DOC, sessionId: "s", segmentId: "g", evidenceProfileId: "p", sequenceFrom: 1, predecessorSegmentHash: null,
  });
  editor.destroy();
  const payload = await verifyCanonicalEvidencePayloadV2(built!.bytes);
  if (!payload.ok) throw new Error(payload.reason);
  return { schema: payload.segment.evidenceSchema, event: payload.segment.events[0]! };
}

describe("the source of a paste in the segment", () => {
  it("writes the outside class as pasteExternal, in a v4 segment that verifies", async () => {
    const { schema, event } = await pasted({ kind: "external", external: "word" });
    expect(schema).toBe("ductus-evidence-segment-v4");
    expect(event).toMatchObject({ source: "paste", pasteExternal: "word" });
    expect(event).not.toHaveProperty("pasteOrigin");
  });

  it("writes a Ductura document as pasteOrigin with the hash of the pasted text", async () => {
    const { schema, event } = await pasted({ kind: "ductura-document", refId: DOC }, "čćž pasted");
    expect(schema).toBe("ductus-evidence-segment-v4");
    expect(event).toMatchObject({
      source: "paste",
      pasteOrigin: { kind: "ductura-document", refId: DOC, textSha256: createHash("sha256").update("čćž pasted", "utf8").digest("hex") },
    });
    expect(event).not.toHaveProperty("pasteExternal");
  });

  it("keeps the old bytes for a paste with no claim", async () => {
    const { schema, event } = await pasted(undefined);
    expect(schema).toBe("ductus-evidence-segment-v2");
    expect(Object.keys(event)).not.toContain("pasteExternal");
  });

  it("refuses both keys on one event, an unknown class and a claim on typing", async () => {
    const editorSegment = async (patch: Record<string, unknown>) => {
      const { isEvidenceSegment } = await import("../document/forensics/evidence-segment-v2");
      const event = {
        sequence: 1, source: "paste", beforeDocumentHash: "a".repeat(64), afterDocumentHash: "b".repeat(64),
        steps: [{ stepType: "replace", from: 1, to: 1, slice: { content: [{ type: "text", text: "a" }] } }], ...patch,
      };
      return isEvidenceSegment({
        evidenceSchema: "ductus-evidence-segment-v4", canonicalization: "RFC8785-JCS", hashAlgorithm: "sha256",
        documentId: DOC, sessionId: "s", segmentId: "g", sequenceFrom: 1, sequenceTo: 1,
        observedStartedAt: "2026-10-20T10:00:00.000Z", observedEndedAt: "2026-10-20T10:00:00.000Z",
        initialDocumentHash: "a".repeat(64), finalDocumentHash: "b".repeat(64), predecessorSegmentHash: null,
        events: [event], captureContext: { editorModel: "prosemirror", transactionFormat: "ductus-edit-steps-v1" }, evidenceProfileId: "p",
      });
    };
    const origin = { kind: "ductura-document", refId: DOC, textSha256: "c".repeat(64) };
    expect(await editorSegment({ pasteExternal: "web" })).toBe(true);
    expect(await editorSegment({ pasteOrigin: origin })).toBe(true);
    expect(await editorSegment({ pasteExternal: "web", pasteOrigin: origin })).toBe(false);
    for (const bad of ["Word", "pdf", null, { url: "x" }]) expect(await editorSegment({ pasteExternal: bad })).toBe(false);
    expect(await editorSegment({ source: "drop", pasteExternal: "web" })).toBe(false);
    expect(await editorSegment({ source: "editor", pasteOrigin: origin })).toBe(false);
  });
});

// The hash is of the text the segment's own steps insert, also where the paste is rewritten before it is written.
describe("the hash of a pasted slice of two paragraphs", () => {
  const heading = { type: "heading", attrs: { level: 1, nodeId: "bbbbbbbb-0000-4000-8000-bbbbbbbbbbbb" }, content: [{ type: "text", text: "Naslov" }] };
  const paragraph = (text?: string) => ({
    type: "paragraph", attrs: { nodeId: "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa" }, ...(text && { content: [{ type: "text", text }] }),
  });

  it.each([
    ["into an empty paragraph under a heading", [heading, paragraph()], 9, "\nAlfa\nBeta"],
    ["at the start of a paragraph under a heading", [heading, paragraph("Uvod")], 9, "\nAlfaBeta"],
    ["at the start of the document", [paragraph("Uvod")], 1, "AlfaBeta"],
    ["in the middle of a paragraph", [paragraph("Uvod")], 3, "Alfa\nBeta"],
  ])("%s", async (_name, content, at, written) => {
    const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: { type: "doc", content } });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder();
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      recordWithSource(recorder, [transaction, ...appendedTransactions],
        { ...NO_OBSERVATION, clipboard: "paste", pasted: { kind: "ductura-document", refId: DOC } }, 1_000);
    });
    const block = (text: string) => editor.schema.nodes.paragraph!.create(null, editor.schema.text(text));
    editor.view.dispatch(editor.state.tr.replace(at, at, new Slice(Fragment.from([block("Alfa"), block("Beta")]), 1, 1)).setMeta("uiEvent", "paste"));
    recorder.close();
    const built = await recorder.takeSegment({
      documentId: DOC, sessionId: "s", segmentId: "g", evidenceProfileId: "p", sequenceFrom: 1, predecessorSegmentHash: null,
    });
    editor.destroy();
    const [event] = (JSON.parse(new TextDecoder().decode(built!.bytes)) as {
      events: { pasteOrigin: { textSha256: string }; steps: { slice?: { content?: { text?: string }[] } }[] }[];
    }).events;
    // Each written block of each slice on its own line, read from the bytes.
    type Written = { text?: string; content?: Written[] };
    const textOf = (node: Written): string => node.text ?? (node.content ?? []).map(textOf).join("");
    const inBytes = event!.steps.map((step) => (step.slice?.content ?? []).map(textOf).join("\n")).join("");
    expect(inBytes).toBe(written);
    expect(event!.pasteOrigin.textSha256).toBe(createHash("sha256").update(written, "utf8").digest("hex"));
  });
});

describe("SourceObserver", () => {
  const paste = (observer: SourceObserver, trusted: boolean, data: DataTransfer) =>
    (observer.plugin.props.handlePaste as unknown as (view: unknown, event: unknown) => void)
      .call(observer.plugin, {}, { isTrusted: trusted, clipboardData: data });
  const drop = (observer: SourceObserver) =>
    (observer.plugin.props.handleDrop as unknown as (view: unknown, event: unknown) => void)
      .call(observer.plugin, {}, { isTrusted: true });

  it("keeps the claim of a trusted paste only, and drops it when a drop follows", () => {
    const observer = new SourceObserver();
    paste(observer, false, clipboard({ "text/plain": "a" }));
    expect(observer.observation.pasted).toBeUndefined();
    paste(observer, true, clipboard({ "text/plain": "a" }));
    expect(observer.observation.pasted).toEqual({ kind: "external", external: "other" });
    drop(observer);
    expect(observer.observation.pasted).toBeUndefined();
  });
});
