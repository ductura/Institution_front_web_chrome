// @vitest-environment jsdom
// ED-POB-37: a citation pasted into a work without its source becomes text. Invented ids, names and markup only.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { pastedCitations, UNLISTED_CITATION } from "./paste-citations";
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
