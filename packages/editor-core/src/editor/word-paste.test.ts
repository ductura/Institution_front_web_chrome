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
import { wordPaste, type WordPictures } from "./word-paste";
import { orderedListNumbers } from "../lists/numbering";

const html = `<html><body><!--StartFragment--><div class="WordSection1">
  <p class="MsoHeading2">Poglavlje</p>
  <p class="MsoNormal" align="right" style="margin-left:36pt"><b>Naš</b> <i>vrt</i> H<span style="vertical-align:sub">2</span>O</p>
  <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;</span></span>Jabuka</p>
  <p style="mso-list:l1 level3 lfo2"><span style="mso-list:Ignore">·&nbsp;</span>Kruška</p>
  <p class="MsoQuote">Navod</p>
</div><!--EndFragment--></body></html>`;

const ref = '<a name="_ftnref1" href="#_ftn1"><span class="MsoFootnoteReference">[1]</span></a>';
const back = '<a name="_ftn1" href="#_ftnref1"><span class="MsoFootnoteReference">[1]</span></a>';
const withNote = (note: string) => `<p class="MsoNormal">Prije${ref}Poslije</p><div id="ftn1"><p class="MsoFootnoteText">${back} ${note}</p></div>`;
const annotated = withNote('Vidi <b>Vrt</b> <i>&amp; voće</i>.<o:p></o:p>');

const ref2 = ref.replaceAll("1", "2");
const back2 = back.replaceAll("1", "2");
const pair = `<p class="MsoNormal">Prije${ref}Između${ref2}Poslije</p>
  <div style="mso-element:footnote-list">
    <div id="ftn2"><p class="MsoFootnoteText">${back2} Druga <i>bilješka</i>.</p></div>
    <div id="ftn1"><p class="MsoFootnoteText">${back} Prva <b>bilješka</b>.</p></div>
  </div>`;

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

  it("keeps alphabetic Word list items nested across generated z, aa and bb markers", () => {
    open(5);
    const initial = editor.getJSON();
    const markers = [..."abcdefghijklmnopqrstuvwxyz"].concat("aa", "bb");
    const fragment = markers.map((marker, index) =>
      `<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">${marker})&nbsp;</span>Stavka ${index + 1}</p>`
    ).join("");
    editor.view.pasteHTML(fragment, new Event("paste") as ClipboardEvent);
    const items = editor.getJSON().content!;
    expect(items).toHaveLength(28);
    expect(items.map(item => [item.type, item.attrs!.level, item.content])).toEqual(
      markers.map((_, index) => ["orderedItem", 1, [{ type: "text", text: `Stavka ${index + 1}` }]]),
    );
    // Labels are regenerated by the documented v5 numbering contract, not copied from Word.
    const blocks = items.map(item => ({ type: item.type!, level: item.attrs!.level }));
    expect(orderedListNumbers(blocks, { levels: true }).slice(25)).toEqual(["z)", "aa)", "ab)"]);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(initial);
  });

  it.each([
    ["mso-list: l0 level2 lfo1", "", "aa)", "aa) Stavka"],
    ["mso-list: l0 level2 lfo1", "mso-list: Ignore", "primjer)", "primjer) Stavka"],
    ["", "mso-list: Ignore", "aa)", "aa) Stavka"],
  ])("retains literal text without a recognized marker and both Word attributes", (paragraphStyle, markerStyle, marker, literal) => {
    open(5);
    editor.view.pasteHTML(
      `<p class="MsoNormal" style="${paragraphStyle}"><span style="${markerStyle}">${marker} </span>Stavka</p>`,
      new Event("paste") as ClipboardEvent,
    );
    expect(editor.getJSON().content![0]!.type).toBe("paragraph");
    expect(editor.getText()).toBe(literal);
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

  it("tells of the pictures it takes out, and keeps none of their bytes", () => {
    const read = (html: string) => { const seen: WordPictures[] = []; return [wordPaste(html, false, (page) => seen.push(page)), seen] as const; };
    const bytes = "data:image/png;base64,AA==";
    expect(read(`<title>Rad</title><p class="MsoNormal"><img src="${bytes}" alt="Graf"></p>`))
      .toEqual(['<p class="MsoNormal">[Slika nije umetnuta – Graf]</p>', [{ pictures: [{ label: "Graf", src: bytes, inTable: false }], alone: true }]]);
    const [output, seen] = read(`<p class="MsoNormal">A src="${bytes}"<img src='${bytes}'></p><table><tbody><tr><td><img src="file:///b.png"></td></tr></tbody></table>`);
    expect(output).toBe('<p class="MsoNormal">A src=""[Slika nije umetnuta]</p><table><tbody><tr><td>[Slika nije umetnuta]</td></tr></tbody></table>');
    expect(seen).toEqual([{ pictures: [{ label: "", src: bytes, inTable: false }, { label: "", src: "file:///b.png", inTable: true }], alone: false }]);
    expect(read('<p class="MsoNormal">Bez slike</p>')[1]).toEqual([]);
    expect(read(`<p>Nije iz Worda<img src="${bytes}"></p>`)).toEqual([`<p>Nije iz Worda<img src="${bytes}"></p>`, []]);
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
    ["1.27cm", 2], ["2.54cm", 4], ["72pt", 4], ["90pt", 5], ["108pt", null], ["9pt", null],
  ] as const)("maps Word margin %s to %s quarter-inch steps", (margin, level) => {
    open(5);
    editor.view.pasteHTML(`<p class="MsoNormal" style="margin-left:${margin}">Tekst</p>`, new Event("paste") as ClipboardEvent);
    expect(editor.getJSON().content![0]!.attrs!.indent).toBe(level);
  });

  it("preserves an unknown list marker as text and leaves a first-line indent alone", () => {
    open(5);
    editor.view.pasteHTML('<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1;margin-left:36pt;text-indent:-18pt"><span style="mso-list:Ignore">članak </span>12</p>', new Event("paste") as ClipboardEvent);
    expect(editor.getText()).toBe("članak 12");
    expect(editor.getJSON().content![0]!.attrs!.indent).toBeNull();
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

  it.each([
    ["one paragraph", '<p class="MsoNormal">Jedan</p>', "paragraph"],
    ["paragraphs", '<p class="MsoNormal">Jedan</p><p class="MsoNormal">Dva</p>', "paragraph"],
    ["a heading", '<p class="MsoNormal">Jedan</p><p class="MsoHeading2">Dva</p>', "heading"],
    ["a quote", '<p class="MsoQuote">Jedan</p>', "quote"],
    ["a list item", '<p class="MsoNormal">Jedan</p><p style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">·&nbsp;</span>Dva</p>', "bulletItem"],
  ])("leaves the cursor behind the pasted text before a next paragraph: %s", async (_name, fragment, type) => {
    for (const version of [4, 5] as const) {
      open(version);
      const recorder = new EvidenceRecorder(undefined, version);
      editor.on("transaction", ({ transaction, appendedTransactions }) => {
        if (transaction.docChanged) recorder.record(changeOf([transaction, ...appendedTransactions], "paste", 1000));
      });
      editor.commands.insertContent("Prije.");
      editor.commands.splitBlock();
      editor.commands.splitBlock();
      editor.commands.insertContent("Iza.");
      const next = editor.getJSON().content![2];
      editor.commands.setTextSelection(9);
      const before = editor.getJSON();
      editor.view.pasteHTML(fragment, { type: "paste", isTrusted: true } as ClipboardEvent);
      const last = editor.state.selection.$from;
      expect(last.parent.type.name).toBe(type);
      expect([last.parent.textContent, last.parentOffset]).toEqual(fragment.includes("Dva") ? ["Dva", 3] : ["Jedan", 5]);
      expect(editor.getJSON().content!.at(-1)).toEqual(next);
      const pasted = editor.getJSON();
      expect(editor.commands.undo()).toBe(true);
      expect(editor.getJSON()).toEqual(before);
      expect(editor.commands.redo()).toBe(true);
      expect(editor.getJSON()).toEqual(pasted);
      editor.commands.insertContent(" dalje");
      expect(editor.getJSON().content!.at(-1)).toEqual(next);
      expect(editor.state.selection.$from.parent.textContent).toMatch(/ dalje$/u);
      recorder.close();
      const built = (await recorder.takeSegment({
        documentId: "rad", sessionId: "sesija", segmentId: "segment",
        evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
      }))!;
      expect(recorder.intact).toBe(true);
      const initial = version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4();
      expect(await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version)))
        .toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built.document) });
      editor.destroy();
    }
  });

  it.each([
    ["repeated reference", annotated.replace(ref, ref + ref)],
    ["repeated target", annotated + '<p id="_ftn1">Drugo</p>'],
    ["external link", annotated.replace("#_ftn1", "https://example.org/#_ftn1")],
    ["missing backlink", annotated.replace(back, "")],
    ["wrong number", annotated.replace("[1]", "[2]")],
    ["duplicate pair", annotated + annotated],
    ["duplicate label", pair.replace(ref2, ref2.replace("[2]", "[1]"))],
    ["duplicate second target", pair + '<span id="_ftn2">Ostaje</span>'],
    ["missing second backlink", pair.replace(back2, "")],
    ["orphan second note", pair.replace(ref2, "")],
    ["conflicting note container", pair.replace('id="ftn2"', 'id="ftn1"')],
    ["crossed backlinks", pair.replace("#_ftnref2", "#_ftnref1")],
    ["second note too long", pair.replace("Druga", "a".repeat(2001))],
    ["extra paragraph in second note", pair.replace("</div>", "<p>Još</p></div>")],
    ["second paragraph", annotated.replace("</div>", '<p class="MsoFootnoteText">Dalje</p></div>')],
    ["unmarked continuation", annotated.replace("</div>", "<p>Još</p></div>")],
    ["extra content", annotated.replace(back, "Važno " + back)],
    ["line break", withNote("Vrt<br>i polje")],
    ["long note", withNote("Vrt" + "a".repeat(1998))],
  ])("leaves all text in place for %s", (_name, fragment) => {
    const box = document.createElement("template");
    box.innerHTML = fragment;
    const before = box.content.textContent;
    box.innerHTML = wordPaste(fragment, true);
    expect(box.content.querySelector("[data-footnote]")).toBeNull();
    expect(box.content.textContent).toBe(before);
  });

  it.each([4, 5] as const)("keeps incomplete pairs readable in one undoable paste on v%i", version => {
    const seen = open(version);
    const before = editor.getJSON();
    editor.view.pasteHTML(pair.replace(back2, ""), { type: "paste", isTrusted: true } as ClipboardEvent);
    expect(editor.state.doc.textContent).toBe("Prije[1]Između[2]Poslije Druga bilješka.[1] Prva bilješka.");
    expect(seen).toEqual(["paste"]);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
  });

  it("keeps both pairs when each paragraph is followed by its own note", () => {
    const box = document.createElement("template");
    box.innerHTML = wordPaste(annotated + annotated.replaceAll("1", "2"), true);
    expect(box.content.querySelectorAll("[data-footnote]")).toHaveLength(2);
    expect(box.content.textContent).toBe("PrijePoslijePrijePoslije");
  });

  it("accepts exactly 2000 code points and keeps longer notes readable in the document", () => {
    open(5);
    const limit = "č".repeat(1999) + "🙂";
    const note = document.createElement("template");
    note.innerHTML = wordPaste(withNote(limit), true);
    expect(note.content.querySelector("[data-footnote]")?.getAttribute("data-text")).toBe(limit);
    editor.view.pasteHTML(withNote(limit + "!"), new Event("paste") as ClipboardEvent);
    expect(editor.state.doc.textContent).toBe("Prije[1]Poslije[1] " + limit + "!");
  });

  it("uses only validated note attributes and escapes text without interpreting it as markup", () => {
    const box = document.createElement("template");
    box.innerHTML = wordPaste(withNote('&lt;b&gt; &amp; "čaj"<script>bad()</script>').replace("<a ", '<a data-content="bad" onclick="bad()" '), true);
    const note = box.content.querySelector("[data-footnote]")!;
    expect(note.getAttribute("data-text")).toBe('<b> & "čaj"');
    expect(note.getAttributeNames()).toEqual(["data-footnote", "data-text"]);
    expect(box.content.textContent).toBe("PrijePoslije");
  });

  it.each([
    [4, "paired notes", pair], [5, "paired notes", pair],
    [4, "blocks", html], [5, "blocks", html], [4, "footnote", annotated], [5, "footnote", annotated],
  ] as const)("replays one trusted paste as one source on v%i for %s", async (version, _kind, fragment) => {
    const seen = open(version);
    const recorder = new EvidenceRecorder(undefined, version);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (transaction.docChanged) recorder.record(changeOf([transaction, ...appendedTransactions], "paste", 1000));
    });
    const before = editor.getJSON();
    editor.view.pasteHTML(fragment, { type: "paste", isTrusted: true } as ClipboardEvent);
    expect(seen).toEqual(["paste"]);
    if (fragment === pair) {
      expect(editor.getJSON().content).toMatchObject([{ type: "paragraph", content: [
        { type: "text", text: "Prije" },
        { type: "footnote", attrs: { text: "Prva bilješka.", content: [
          { text: "Prva ", marks: [] }, { text: "bilješka", marks: ["bold"] }, { text: ".", marks: [] },
        ] } },
        { type: "text", text: "Između" },
        { type: "footnote", attrs: { text: "Druga bilješka.", content: [
          { text: "Druga ", marks: [] }, { text: "bilješka", marks: ["italic"] }, { text: ".", marks: [] },
        ] } },
        { type: "text", text: "Poslije" },
      ] }]);
    }
    if (fragment === annotated) {
      expect(editor.getJSON().content).toMatchObject([{ type: "paragraph", content: [
        { type: "text", text: "Prije" },
        { type: "footnote", attrs: { text: "Vidi Vrt & voće.", content: [
          { text: "Vidi ", marks: [] }, { text: "Vrt", marks: ["bold"] }, { text: " ", marks: [] },
          { text: "& voće", marks: ["italic"] }, { text: ".", marks: [] },
        ] } },
        { type: "text", text: "Poslije" },
      ] }]);
    }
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
    const after = editor.getJSON();
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.getJSON()).toEqual(after);
    expect(seen).toEqual(["paste", "unattributed", "unattributed"]);
  });
});
