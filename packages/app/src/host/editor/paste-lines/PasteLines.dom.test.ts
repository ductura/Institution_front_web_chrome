// @vitest-environment jsdom
// ED-POB-11: the lines of a passage from a PDF, joined on the student's click after a real paste; the paste and the
// join are recorded and replay to the same document. Invented texts only.
import { webcrypto } from "node:crypto";

import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/schema";
import { revisionZeroDocumentV4 } from "../../../../../editor-core/src/document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../../../../../editor-core/src/document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../../../../../editor-core/src/document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../../../../../editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "../../../../../editor-core/src/editor/capture";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4, tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { commitFixWithPoint, type CommitFix } from "../fix-checkpoint/fix-checkpoint";
import { fixCheckpointHr } from "../fix-checkpoint/messages.hr";
import { pasteLinesHr as t } from "./messages.hr";
import { brokenLines } from "./paste-lines";
import { PasteLines } from "./PasteLinesHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The page of these tests has no Web Crypto; the evidence is hashed with Node's.
if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const PDF = [
  "Kišni vrt zadržava vodu s krova i polako je vraća u tlo kroz slo-",
  "jeve pijeska i šljunka. Biljke pritom podnose i sušu i kratko ",
  "stajanje vode, pa ih se sadi u nizu.",
  "Drugi odlomak govori o održavanju, koje je potrebno dvaput na go-",
  "dinu, u proljeće i u jesen.",
].join("\r\n");
const JOINED = [
  "Kišni vrt zadržava vodu s krova i polako je vraća u tlo kroz slojeve pijeska i šljunka. Biljke pritom podnose i sušu i kratko stajanje vode, pa ih se sadi u nizu.",
  "Drugi odlomak govori o održavanju, koje je potrebno dvaput na godinu, u proljeće i u jesen.",
];
const shape = (text: string) => brokenLines(text)?.map(({ next }) => next) ?? null;

describe("which pasted text is a passage with broken lines", () => {
  it("tells a line end inside a sentence, inside a word and at the end of a paragraph apart", () => {
    expect(shape(PDF)).toEqual(["word", "space", "end", "word", "end"]);
  });
  it("ends a paragraph at an empty line, before an item and around a page number", () => {
    const line = "Redak koji je dovoljno dug da izgleda kao tiskan";
    expect(shape(`${line}\n${line}\n\n${line}\n${line}`)).toEqual(["space", "end", "space", "end"]);
    expect(shape(`${line}\n${line}\n1. ${line}\n${line}`)).toEqual(["space", "end", "space", "end"]);
    expect(shape(`${line}\n${line}\n14\n${line}\n${line}`)).toEqual(["space", "end", "end", "space", "end"]);
  });
  it("keeps the hyphen before a capital letter", () => {
    expect(shape(`${"Dugi redak teksta koji završava imenom Ana-"}\nMarija i nastavlja se dalje do kraja retka\ni još jednim retkom iste duljine kao gore`)![0]).toBe("space");
  });
  it("handles a paste with more lines than the argument limit", () => {
    expect(brokenLines("a\n".repeat(150_000))).toBeNull();
  });
  it("uses the upper median for an even number of nonempty lines", () => {
    const long = "a".repeat(30);
    expect(shape([long, "b", long, "c"].join("\n"))).toEqual(["space", "space", "space", "end"]);
    expect(shape([long, "b", "c", "d"].join("\n"))).toBeNull();
  });
  it("does not ask about real paragraphs, short lines or two lines", () => {
    expect(shape(["Prvi odlomak je cijela rečenica.", "Drugi odlomak je cijela rečenica.", "Treći odlomak je cijela rečenica."].join("\n"))).toBeNull();
    expect(shape("jabuke\nkruške\nšljive\nmarelice")).toBeNull();
    expect(shape("Redak koji je dovoljno dug da izgleda kao\ntiskan i nastavlja se u idućem")).toBeNull();
  });
});

describe("Spoji retke", () => {
  let root: Root | undefined;
  let editor: Editor;
  let recorder: EvidenceRecorder;
  let initial: CanonicalDocumentV4;
  afterEach(() => { act(() => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; });

  const mount = async (type = "paragraph", commit?: (editor: Editor) => CommitFix) => {
    const node = (n: number, text: string) => ({ type, id: `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`, children: [{ type: "text", text, marks: [] }] });
    initial = { ...revisionZeroDocumentV4(), nodes: [node(1, "Uvod. Kraj."), node(2, "Iza.")] } as unknown as CanonicalDocumentV4;
    recorder = new EvidenceRecorder(undefined, 4);
    const place = document.body.appendChild(document.createElement("div"));
    editor = new Editor({
      element: place, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: canonicalToTiptapV4(initial) as JSONContent,
    });
    let clock = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (!transaction.docChanged) return;
      recorder.record(changeOf([transaction, ...appendedTransactions], "editor", clock += 1000));
      recorder.close();
    });
    editor.commands.setTextSelection(7);
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => { root!.render(h(PasteLines, { editor, commit: commit?.(editor) })); });
  };
  const paste = async (text: string, html = "") => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { getData: (kind: string) => (kind === "text/plain" ? text : kind === "text/html" ? html : ""), types: ["text/plain"], files: [] } });
    await act(async () => { editor.view.dom.dispatchEvent(event); await new Promise((r) => setTimeout(r, 0)); });
  };
  const offered = () => document.querySelector("[data-paste-lines]") !== null;
  const click = (label: string) => act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
  /** Runs `act` a minute later by the clock the undo history reads. */
  const later = async (act: () => Promise<void>) => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 60_000);
    try { await act(); } finally { clock.mockRestore(); }
  };
  const lines = () => editor.state.doc.content.content.map((block) => block.textContent);

  it.each(["paragraph", "bulletItem", "quote"])("joins the lines in a %s, leaves the text around them, undoes and replays", async (type) => {
    await mount(type);
    await paste(PDF);
    expect(lines()).toHaveLength(6);
    expect(offered()).toBe(true);
    await later(() => click(t.join));
    const joined = [`Uvod. ${JOINED[0]}`, `${JOINED[1]}Kraj.`, "Iza."];
    expect(lines()).toEqual(joined);
    expect(editor.state.selection.from).toBe(editor.state.doc.child(0).nodeSize + 1 + JOINED[1]!.length);
    expect(document.body.textContent).toContain(t.joined);
    await act(async () => { editor.commands.undo(); });
    // ED-POB-14: the paste and the join go back in one step, however late the join came.
    expect(editor.state.doc.textContent).toBe("Uvod. Kraj.Iza.");
    await act(async () => { editor.commands.redo(); });
    expect(lines()).toEqual(joined);
    const built = (await recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    expect(built.segment.events).toHaveLength(4);
    const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
    const now = tiptapToCanonicalV4(editor.getJSON());
    expect(replay.ok && JSON.parse(replay.canonicalDocument)).toEqual(now.ok && now.doc);
  });

  it("is not offered when the clipboard says where the paragraphs are, and lapses when the text changes", async () => {
    await mount();
    await paste(PDF, PDF.split("\r\n").map((line) => `<p>${line}</p>`).join(""));
    expect(offered()).toBe(false);
    await paste(PDF);
    expect(offered()).toBe(true);
    await act(async () => { editor.commands.insertContent("x"); });
    expect(offered()).toBe(false);
  });

  it("without a connection joins nothing, keeps the offer and the sheet open, and says why (R-139)", async () => {
    const run = vi.fn();
    await mount("paragraph", (e) => commitFixWithPoint(e, "rad", { run } as never));
    await paste(PDF);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try { await click(t.join); } finally { online.mockRestore(); }
    expect(lines()).toHaveLength(6);
    expect(offered()).toBe(true);
    expect(editor.isEditable).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(fixCheckpointHr.stopped);
  });

  it("joins once the point is kept, and says what to check when the saving is not confirmed (R-139)", async () => {
    const answers = [{ applied: false, message: "Nema točke." }, { applied: true, message: "Provjerite." }];
    await mount("paragraph", (e) => async (tr) => {
      const answer = answers.shift()!;
      if (answer.applied) e.view.dispatch(tr);
      return answer;
    });
    await paste(PDF);
    await click(t.join);
    expect(lines()).toHaveLength(6);
    await click(t.join);
    expect(lines()).toHaveLength(3);
    expect(offered()).toBe(false);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("Provjerite.");
  });

  it("leaves the lines as they came when asked to", async () => {
    await mount();
    await paste(PDF);
    await click(t.keep);
    expect(offered()).toBe(false);
    expect(lines()).toHaveLength(6);
  });

  it("uses no forbidden term", () => {
    for (const text of Object.values(t)) expect(findForbiddenTerms(text)).toEqual([]);
  });
});
