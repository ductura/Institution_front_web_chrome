// @vitest-environment jsdom
// ED-POB-37: a citation pasted into a work without its source becomes text. Invented ids, names and markup only.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { FOOTNOTE_CITED, pastedCitations, UNLISTED_CITATION } from "./paste-citations";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const KNOWN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BLOCK = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SOURCE = { id: KNOWN, type: "book", authors: [{ kind: "organization", name: "Alfa" }], year: 2020, title: "Ogledni naslov", place: "Ogledni grad", publisher: "Ogledni nakladnik" };
const cite = (id: string, text = "", more = "") => `<span data-citation="" data-source-id="${id}"${more}>${text}</span>`;
const read = (html: string) => pastedCitations(html, (id) => id === KNOWN);

let editor: Editor;
afterEach(() => editor?.destroy());
function open(version: 4 | 5 = 4, block: JSONContent = { type: "paragraph", attrs: { nodeId: BLOCK }, content: [{ type: "text", text: "Uvod " }] }) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", attrs: { sources: [SOURCE] }, content: [block] },
  });
  editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize - 1);
}
const paste = (html: string) => editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
const inline = () => (editor.getJSON() as JSONContent).content!.flatMap((block) => (block.content ?? []).map((node) => node.type === "text" ? node.text : `<${node.type} ${node.attrs?.sourceId}>`));

describe("pastedCitations", () => {
  it("leaves a page without citations, and one whose sources are all listed, exactly as it came", () => {
    for (const html of ["<p>Običan tekst (Alfa, 2020)</p>", `<P>a${cite(KNOWN, "(Alfa, 2020)")}</P>`]) expect(read(html)).toBe(html);
  });
  it("joins the texts of citations that touch, three as two, and no others", () => {
    const words = (html: string) => { const box = document.createElement("div"); box.innerHTML = read(html); return box.textContent; };
    const [a, b, c] = ["(Alfa, 2020)", "(Beta, 1973)", "(Gama, 1999)"].map((text) => cite(OTHER, text));
    expect(words(`<p>${a}${b}${c}</p>`)).toBe("(Alfa, 2020; Beta, 1973; Gama, 1999)");
    expect(words(`<p>${a} ${b}</p>`)).toBe("(Alfa, 2020) (Beta, 1973)");
    expect(words(`<p>${a}</p><p>${b}</p>`)).toBe("(Alfa, 2020)(Beta, 1973)");
    expect(words(`<p>${a}${cite(OTHER)}${b}</p>`)).toBe(`(Alfa, 2020)${UNLISTED_CITATION}(Beta, 1973)`);
    expect(words(`<p>${cite(OTHER, "[1]")}${cite(OTHER, "[2]")}</p>`)).toBe("[1][2]");
  });
});

describe("pasting a citation", () => {
  it.each([4, 5] as const)("keeps it on v%i only when the work lists its source, and adds no source", (version) => {
    open(version);
    paste(`<p data-pm-slice="1 1 []">Prema ${cite(KNOWN, "(Alfa, 2020)")} i ${cite(OTHER, "(Beta, 1973, str. 12)", ' data-locator="str. 12"')} dalje</p>`);
    expect(inline()).toEqual(["Uvod Prema ", `<citation ${KNOWN}>`, " i (Beta, 1973, str. 12) dalje"]);
    expect(editor.state.doc.attrs.sources).toEqual([SOURCE]);
  });
  it("takes the whole paste back in one undo", () => {
    open();
    const before = editor.getJSON();
    paste(`<p>Prvi ${cite(OTHER, "(Beta, 1973)")}</p><p>Drugi ${cite(KNOWN)}</p>`);
    expect(editor.getText()).toContain("(Beta, 1973)");
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
  });
  it("says that the source is not listed when the copy carried no text, instead of losing the place", () => {
    open();
    paste(`<p data-pm-slice="1 1 []">Prema ${cite(OTHER)} dalje</p>`);
    expect(inline()).toEqual([`Uvod Prema ${UNLISTED_CITATION} dalje`]);
  });
  it("keeps a citation copied alone, and one in a table cell, as text", () => {
    open();
    paste(`<span data-citation="" data-source-id="${OTHER}" data-pm-slice="0 0 []">(Beta, 1973)</span>`);
    expect(inline()).toEqual(["Uvod (Beta, 1973)"]);
    paste(`<table><tr><td>A</td><td>${cite(OTHER, "(Beta, 1973)")}</td></tr><tr><td>B</td><td>${cite(OTHER)}</td></tr></table>`);
    const table = JSON.stringify(editor.getJSON());
    expect(table).toContain('"(Beta, 1973)"');
    expect(table).toContain(`"${UNLISTED_CITATION}"`);
  });
  it("takes hostile content of such a span as plain text only", () => {
    open();
    const ran = vi.fn();
    (globalThis as Record<string, unknown>).pasteRan = ran;
    paste(`<p>${cite(OTHER, `<a href="javascript:pasteRan()" onclick="pasteRan()">(Beta,</a><img src="x" onerror="pasteRan()"> 1973)<script>pasteRan()</script>`)}</p>`);
    expect(ran).not.toHaveBeenCalled();
    expect(editor.getHTML()).not.toMatch(/javascript:|onerror|onclick|<img|<script|<a /u);
    expect(editor.getText()).toContain("(Beta, 1973)");
    delete (globalThis as Record<string, unknown>).pasteRan;
  });
});

describe("pasting a formatted footnote", () => {
  const run = (text: string, ...marks: unknown[]) => ({ type: "text", text, marks });
  const cited = (sourceId: string, locator?: string) => ({ type: "citation", sourceId, ...(locator ? { locator } : {}) });
  const note = (text: string, content: unknown, texts?: unknown) => {
    const span = document.createElement("span");
    for (const [name, value] of Object.entries({ "data-footnote": "", "data-text": text, "data-content": typeof content === "string" ? content : JSON.stringify(content), ...(texts === undefined ? {} : { [FOOTNOTE_CITED]: typeof texts === "string" ? texts : JSON.stringify(texts) }) })) span.setAttribute(name, value);
    return `<p data-pm-slice="1 1 []">Vrt${span.outerHTML} raste</p>`;
  };
  const pasted = (html: string, version: 4 | 5 = 4) => {
    open(version);
    paste(html);
    const found = (editor.getJSON() as JSONContent).content!.flatMap((block) => block.content ?? []).filter(({ type }) => type === "footnote");
    expect(found).toHaveLength(1);
    expect(editor.getText()).toContain("raste");
    expect((version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(editor.getJSON())).toMatchObject({ ok: true });
    return found[0]!.attrs as { text: string; content: unknown };
  };

  it.each([4, 5] as const)("keeps on v%i the citation of a listed source and makes the other one text, with the text of the note after it", (version) => {
    const got = pasted(note("Usp. i , dalje.", [run("Usp. "), cited(KNOWN), run("i ", "bold"), cited(OTHER, "12"), run(", dalje.")], ["(Alfa, 2020)", "(Beta, 1973, str. 12)"]), version);
    expect(got).toEqual({
      text: "Usp. i (Beta, 1973, str. 12), dalje.",
      content: [run("Usp. "), cited(KNOWN), run("i ", "bold"), run("(Beta, 1973, str. 12), dalje.")],
      ...(version === 5 && { id: null }),
    });
    expect(editor.state.doc.attrs.sources).toEqual([SOURCE]);
    expect(editor.getHTML()).not.toContain(FOOTNOTE_CITED);
  });
  it("leaves a note whose sources are all listed exactly as it came", () => {
    const html = note("Usp. dalje.", [run("Usp. "), cited(KNOWN), run("dalje.")], ["(Alfa, 2020)"]);
    expect(read(html)).toBe(html);
  });
  it("joins citations that touch in one bracket, and no others", () => {
    const three = pasted(note("Usp. i.", [run("Usp. "), cited(OTHER), cited(OTHER), cited(OTHER), run("i.")], ["(Beta, 1973)", "(Gama, 1999)", "(Delta, 2001)"]));
    expect(three.text).toBe("Usp. (Beta, 1973; Gama, 1999; Delta, 2001)i.");
    const apart = pasted(note("Usp. i.", [run("Usp. "), cited(OTHER), cited(KNOWN), cited(OTHER), run("i.")], ["(Beta, 1973)", "(Alfa, 2020)", "(Gama, 1999)"]));
    expect(apart.content).toEqual([run("Usp. (Beta, 1973)"), cited(KNOWN), run("(Gama, 1999)i.")]);
  });
  it.each([
    ["no texts", undefined], ["broken texts", "[\"(Beta"], ["another number of texts", ["(Beta, 1973)", "(Gama, 1999)"]],
    ["a text that is no text", [{ a: 1 }]], ["an empty text", [" "]], ["a forbidden character", ["(Beta\u0000, 1973)"]],
  ])("says that the source is not listed when the copy gives %s", (_name, texts) => {
    expect(pasted(note("Usp. dalje.", [run("Usp. "), cited(OTHER), run("dalje.")], texts)).text).toBe(`Usp. ${UNLISTED_CITATION}dalje.`);
  });
  it.each([
    ["broken JSON", "[{"], ["no list", { type: "text" }], ["an empty list", []], ["an unknown node", [run("Usp. dalje."), { type: "image" }]],
    ["a mark a note does not take", [run("Usp. dalje.", "underline"), cited(OTHER)]], ["a link that runs a script", [run("Usp. dalje.", { type: "link", href: "javascript:x()" }), cited(OTHER)]],
    ["text of another note", [run("Nešto drugo."), cited(OTHER)]], ["a source id that is none", [run("Usp. dalje."), cited("x")]],
  ])("takes a note with %s as a plain note with its text", (_name, content) => {
    expect(pasted(note("Usp. dalje.", content, ["(Beta, 1973)"]))).toEqual({ text: "Usp. dalje.", content: null });
  });
  it("takes markup in the text of a citation as plain text", () => {
    const got = pasted(note("Usp.", [run("Usp. "), cited(OTHER)], ["(<img src=x onerror=x()>, 1973)"]));
    expect(got.text).toBe("Usp. (<img src=x onerror=x()>, 1973)");
    expect(editor.view.dom.querySelector("img")).toBeNull();
  });
  it("keeps a note whole when its citation as text would not fit in it", () => {
    const long = "a".repeat(1990);
    expect(pasted(note(long, [run(long), cited(OTHER)], ["(Beta, 1973)"]))).toEqual({ text: long, content: [run(long), cited(OTHER)] });
  });
  it("goes back in one undo", () => {
    open();
    const before = editor.getJSON();
    paste(note("Usp.", [run("Usp. "), cited(OTHER)], ["(Beta, 1973)"]));
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
  });
});
