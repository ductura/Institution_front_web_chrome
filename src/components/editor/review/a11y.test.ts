// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3, createEditorExtensionsV5 } from "@/editor";
import { fixFinding, canFix } from "./a11y-fix";
import { runChecks, withAdvice } from "./checks";
import { readReviewDoc } from "./model";

const ENGLISH = "The results of this study show that the method is useful for students.";
const find = (editor: Editor) => runChecks(readReviewDoc(editor.state.doc), ["a11y"]);
const notes = (editor: Editor) => find(editor).map((finding) => finding.note);
const make = (...content: object[]) => new Editor({ extensions: createEditorExtensionsV5(), content: { type: "doc", content } });
const text = (value: string) => [{ type: "text", text: value }];
const heading = (level: number) => ({ type: "heading", attrs: { level }, content: text("Naslov") });
const paragraph = (value: string) => ({ type: "paragraph", content: text(value) });
const image = (attrs: object) => ({ type: "image", attrs: { widthPercent: 50, align: "center", landscape: false, ...attrs } });
const table = (header: boolean) => ({ type: "table", attrs: { rows: [["Godina", "Broj"], ["2025.", "4"]], header, stripes: false, landscape: false } });
const formula = (tex: string) => ({ type: "formula", attrs: { tex } });

/** Each check: a document that passes, one that fails with this note, and what "Popravi" leaves behind. */
const CASES = [
  ["zamjenski tekst", image({ alt: "Graf rasta", title: "Rast" }), image({ title: "Rast" }), "altFromTitle"],
  ["redoslijed naslova", [heading(1), heading(2)], [heading(1), heading(3)], "level:2"],
  ["zaglavlje tablice", table(true), table(false), "header"],
  ["jezik", paragraph("Rezultati pokazuju da je metoda korisna studentima na svim godinama."), paragraph(ENGLISH), "lang"],
  ["MathML", formula("E = mc^2"), formula("$E = mc^2$"), "math"],
] as const;

describe("ED-NOV-01: provjera pristupačnosti", () => {
  it.each(CASES)("%s: prolazi, pada i popravlja se jednim korakom", (_name, good, bad, note) => {
    const passing = make(...[good].flat());
    expect(notes(passing)).toEqual([]);
    const editor = make(...[bad].flat());
    expect(notes(editor)).toEqual([note]);
    // The editor gives blocks their ids with the first edit; ids aside, one undo brings the document back.
    const plain = () => JSON.stringify(editor.getJSON(), (key, value: unknown) => (key === "nodeId" ? undefined : value));
    const before = plain();
    expect(fixFinding(editor, find(editor)[0]!)).toBe(true);
    expect(notes(editor)).toEqual([]);
    editor.commands.undo();
    expect(plain()).toBe(before);
    passing.destroy();
    editor.destroy();
  });

  it("slika bez naslova traži autorove riječi, pa nema „Popravi”", () => {
    const editor = make(image({}));
    const [finding] = find(editor);
    expect(finding?.note).toBe("alt");
    expect(canFix(finding!)).toBe(false);
    expect(fixFinding(editor, finding!)).toBe(false);
    editor.destroy();
  });

  it("ulazi samo u Pregled, ne i u provjere bez popisa", () => {
    const editor = make(heading(1), heading(3));
    const model = readReviewDoc(editor.state.doc);
    expect(runChecks(model, null).some((finding) => finding.kind === "a11y")).toBe(false);
    expect(withAdvice(["hole"])).toContain("a11y");
    expect(withAdvice([])).toEqual([]);
    editor.destroy();
  });

  it("rad čija su poglavlja razine 2 ne preskače ništa i njegovi se brojevi ne diraju", () => {
    const chapters = make(heading(2), heading(2), heading(3), heading(2));
    expect(notes(chapters)).toEqual([]);
    chapters.destroy();
  });

  it("„Popravi” za jezik ne prepisuje oznaku drugog jezika", () => {
    const german = { type: "text", text: "Guten Tag", marks: [{ type: "lang", attrs: { lang: "de" } }] };
    const editor = make({ type: "paragraph", content: [...text(`${ENGLISH} `), german] });
    expect(fixFinding(editor, find(editor)[0]!)).toBe(true);
    const marked: [string, unknown][] = [];
    editor.state.doc.descendants((node) => { if (node.isText) marked.push([node.text!, node.marks[0]?.attrs["lang"]]); });
    expect(marked).toEqual([[`${ENGLISH} `, "en"], ["Guten Tag", "de"]]);
    editor.destroy();
  });

  it("stariji oblik rada bez oznake jezika i zamjenskog teksta ne traži ono što ne može upisati", () => {
    const editor = new Editor({ extensions: createEditorExtensionsV3(), content: { type: "doc", content: [paragraph(ENGLISH), image({ title: "Rast" })] } });
    expect(notes(editor)).toEqual([]);
    editor.destroy();
  });
});
