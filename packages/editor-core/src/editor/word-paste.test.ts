// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { StorableInput } from "./storable-input";
import { SourceObserver, sourceOfChange } from "./source";
import { EvidenceRecorder, changeOf } from "./capture";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { wordPaste } from "./word-paste";

const html = `<html><body><!--StartFragment--><div class="WordSection1">
  <p class="MsoHeading2">Poglavlje</p>
  <p class="MsoNormal" align="right" style="margin-left:36pt"><b>Naš</b> <i>vrt</i> H<span style="vertical-align:sub">2</span>O</p>
  <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;</span></span>Jabuka</p>
  <p style="mso-list:l1 level3 lfo2"><span style="mso-list:Ignore">·&nbsp;</span>Kruška</p>
  <p class="MsoQuote">Navod</p>
</div><!--EndFragment--></body></html>`;

let editor: Editor;
afterEach(() => editor?.destroy());

function open(version: 4 | 5) {
  const observer = new SourceObserver();
  editor = new Editor({
    element: document.createElement("div"),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: [...(version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4()), StorableInput, observer.extension],
    content: (version === 5 ? canonicalToTiptapV5(revisionZeroDocumentV5()) : canonicalToTiptapV4(revisionZeroDocumentV4())) as JSONContent,
  });
  const seen: string[] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all = [transaction, ...appendedTransactions];
    if (transaction.docChanged) seen.push(sourceOfChange(all, observer.take(all)));
  });
  return seen;
}

describe("pasting from Word", () => {
  it.each([4, 5] as const)("preserves supported formatting on v%i", (version) => {
    const seen = open(version);
    const initial = editor.getJSON();
    editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
    const body = editor.getJSON();
    expect(body.content!.map(n => n.type)).toEqual(["heading", "paragraph", "orderedItem", "bulletItem", "quote"]);
    expect(body.content![0]!.attrs!.level).toBe(2);
    expect(body.content![1]!.content!.flatMap(t => t.marks?.map(m => m.type) ?? [])).toEqual(["bold", "italic", "sub"]);
    expect(body.content![2]!.content).toEqual([{ type: "text", text: "Jabuka" }]);
    expect(body.content![3]!.content).toEqual([{ type: "text", text: "Kruška" }]);
    expect(seen).toEqual(["unattributed"]);
    if (version === 5) {
      expect(body.content![1]!.attrs).toMatchObject({ align: "right", indent: 2 });
      expect(body.content![3]!.attrs!.level).toBe(2);
      expect(tiptapToCanonicalV5(body).ok).toBe(true);
    } else {
      expect(body.content![1]!.attrs).not.toHaveProperty("align");
      expect(body.content![3]!.attrs).not.toHaveProperty("level");
      expect(tiptapToCanonicalV4(body).ok).toBe(true);
    }
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(initial);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.getJSON()).toEqual(body);
  });

  it("keeps ordinary, internal, table and preformatted HTML on their normal paths", () => {
    for (const fragment of [
      "<p>Citiram MsoNormal.</p>", '<p data-pm-slice="1 1 []" class="MsoNormal">Unutra</p>',
      '<table><tr><td><p class="MsoNormal">A</p></td></tr></table>', '<pre class="MsoNormal">x</pre>',
    ]) expect(wordPaste(fragment, true)).toBe(fragment);
  });

  it.each([4, 5] as const)("marks missing Word images without merging adjacent words on v%i", (version) => {
    const seen = open(version);
    const initial = editor.getJSON();
    const fragment = '<p class="MsoNormal">Prije<img src="file:///graf.png" alt="Graf">Poslije<img></p>';
    editor.view.pasteHTML(fragment, new Event("paste") as ClipboardEvent);
    const text = "Prije[Slika nije umetnuta – Graf]Poslije[Slika nije umetnuta]";
    expect(editor.getText()).toBe(text);
    expect(editor.getHTML()).not.toContain("graf.png");
    expect(seen).toHaveLength(1);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(initial);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.getText()).toBe(text);
  });

  it("treats image descriptions as text, never as markup or attachment ids", () => {
    const fragment = '<p class="MsoNormal"><img alt="&lt;b&gt;" data-atom="image"><svg><title>Čaj</title></svg><v:imagedata /></p>';
    const output = wordPaste(fragment, false);
    expect(output).toBe("<p class=\"MsoNormal\">[Slika nije umetnuta – &lt;b&gt;][Slika nije umetnuta – Čaj][Slika nije umetnuta]</p>");
  });

  it("keeps the surrounding sentence intact and never takes Word ids or provenance", () => {
    open(5);
    editor.commands.insertContent("AB");
    editor.commands.setTextSelection(2);
    const id = editor.getJSON().content![0]!.attrs!.nodeId;
    editor.view.pasteHTML('<p class="MsoNormal" align="center" data-node-id="foreign"><span data-paste-id="foreign" data-imported="1"><b>č</b></span></p>', new Event("paste") as ClipboardEvent);
    const body = editor.getJSON();
    expect(body.content).toHaveLength(1);
    expect(body.content![0]!.attrs).toMatchObject({ nodeId: id, align: null });
    expect(body.content![0]!.content![1]).toEqual({ type: "text", text: "č", marks: [{ type: "bold" }] });
    expect(editor.getText()).toBe("AčB");
  });

  it.each([
    ["0.25in", 1], ["18pt", 1], ["0.635cm", 1], ["24px", 1],
    ["1.27cm", 2], ["2.54cm", 4], ["72pt", 4], ["90pt", 0], ["9pt", 0],
  ] as const)("maps Word margin %s to %i quarter-inch steps", (margin, level) => {
    open(5);
    editor.view.pasteHTML(`<p class="MsoNormal" style="margin-left:${margin}">Tekst</p>`, new Event("paste") as ClipboardEvent);
    expect(editor.getJSON().content![0]!.attrs!.indent).toBe(level);
  });

  it("preserves an unknown list marker as text and leaves a first-line indent alone", () => {
    open(5);
    editor.view.pasteHTML('<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1;margin-left:36pt;text-indent:-18pt"><span style="mso-list:Ignore">članak </span>12</p>', new Event("paste") as ClipboardEvent);
    expect(editor.getText()).toBe("članak 12");
    expect(editor.getJSON().content![0]!.attrs!.indent).toBe(0);
  });

  it("preserves superscript, strike and supported links without copying handlers", () => {
    open(5);
    const fragment = '<p class="MsoNormal" onclick="ignored()"><span style="vertical-align:super">3</span><s>staro</s><a href="https://example.org/">Izvor</a></p>';
    editor.view.pasteHTML(fragment, new Event("paste") as ClipboardEvent);
    const text = editor.getJSON().content![0]!.content!;
    expect(text.flatMap(n => n.marks!.map(mark => mark.type))).toEqual(["sup", "strike", "link"]);
    expect(editor.getHTML()).not.toContain("onclick");
  });

  it.each([4, 5] as const)("replays consecutive pastes separated by Enter on v%i", async version => {
    const seen = open(version);
    const recorder = new EvidenceRecorder(undefined, version);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (!transaction.docChanged) return;
      recorder.record(changeOf([transaction, ...appendedTransactions], seen.at(-1) === "paste" ? "paste" : "unattributed", seen.length * 1000));
      recorder.close();
    });
    function paste(fragment: string) {
      editor.view.pasteHTML(fragment, { type: "paste", isTrusted: true, clipboardData: { getData: () => fragment } } as unknown as ClipboardEvent);
    }
    paste(html);
    editor.commands.splitBlock();
    paste(html);
    editor.commands.splitBlock();
    paste('<p class="MsoHeading2">Zadnji</p>');
    expect(editor.getJSON().content!.filter(n => n.type === "heading")).toHaveLength(3);
    expect(seen.filter(source => source === "paste")).toHaveLength(3);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    const built = (await recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "segment",
      evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    expect(recorder.intact).toBe(true);
    expect(built.eventCount).toBe(7);
    const initial = version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4();
    const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version));
    expect(replay).toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built.document) });
    const final = version === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
    expect(final.ok && final.doc).toEqual(JSON.parse(new TextDecoder().decode(built.document)));
  });

  it.each([4, 5] as const)("replays one trusted paste as one source on v%i", async version => {
    const seen = open(version);
    const recorder = new EvidenceRecorder(undefined, version);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (transaction.docChanged) recorder.record(changeOf([transaction, ...appendedTransactions], "paste", 1000));
    });
    editor.view.pasteHTML(html, { type: "paste", isTrusted: true } as ClipboardEvent);
    expect(seen).toEqual(["paste"]);
    recorder.close();
    const built = (await recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "segment",
      evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    expect(built.eventCount).toBe(1);
    const initial = version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4();
    const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version));
    expect(replay).toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built.document) });
    const final = version === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
    expect(final.ok && final.doc).toEqual(JSON.parse(new TextDecoder().decode(built.document)));
  });
});
