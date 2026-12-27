// ED-POB-38: the teacher's view of a submitted footnote with formatted text and a citation. Invented text only.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { citationStyleOf, DEFAULT_STYLE_ID } from "../../../editor/citation-styles/catalog";
import { referencesOf } from "./references";
import V4Blocks from "./V4Blocks";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const source = (n: number, family: string) => ({ id: id(n), type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2019, title: `Ogledna knjiga ${n}`, place: "Zagreb", publisher: "Naklada Proba" });
const words = (text: string, marks: unknown[] = []) => ({ type: "text", text, marks });
const cite = (n: number, locator?: string) => ({ type: "citation", sourceId: id(n), ...(locator ? { locator } : {}) });
const note = (bold: string) => ({
  type: "footnote", text: `Usporedi  i ${bold} te opis.`,
  content: [words("Usporedi "), cite(901, "4"), words(" i "), words(bold, ["bold"]), words(" te "), words("opis", ["italic", { type: "link", href: "https://primjer.invalid/opis" }]), words(".")],
});
const NOTE = note("važan dio");
const OLD = { type: "footnote", text: "Obična bilješka." };
const work = (...children: unknown[]) => ({
  schemaVersion: 4, sources: [source(901, "Prva"), source(902, "Druga")], nodes: [{ type: "paragraph", id: id(1), children: [words("Tekst"), ...children] }],
});
const WORK = work(NOTE, words(" dalje "), cite(902), OLD);

describe("a submitted footnote with formatted text and a citation", () => {
  it("is shown to the teacher with its formatting, and its source is in the literature", () => {
    const out = renderToStaticMarkup(h(V4Blocks, { document: WORK as never }));
    expect(out).toContain("<strong>važan dio</strong>");
    expect(out).toContain("<em>opis</em>");
    expect(out).not.toContain("<a ");
    const seen = referencesOf(WORK as never);
    expect(seen.footnotes).toEqual(["Usporedi (Prva, 2019: 4) i važan dio te opis.", "Obična bilješka."]);
    expect(seen.literature).toHaveLength(2);
    // In the footnote system the citation in the note is no note of its own, and names its source in full.
    const asNotes = referencesOf(WORK as never, { style: citationStyleOf(DEFAULT_STYLE_ID)!, footnotes: true } as never);
    expect(asNotes.footnotes).toHaveLength(3);
    expect(asNotes.footnotes[0]).toBe("Usporedi Prva, Ana (2019) Ogledna knjiga 901. Zagreb: Naklada Proba, str. 4 i važan dio te opis.");
    const old = referencesOf(work(OLD, cite(902)) as never);
    expect([old.footnotes, old.formatted.size, old.literature.length]).toEqual([["Obična bilješka."], 0, 1]);
  });

  it("numbers its source at its place in a numeric style", () => {
    const seen = referencesOf(WORK as never, { style: citationStyleOf("ieee")!, footnotes: false });
    expect(seen.footnotes[0]).toContain("[1");
    expect([...seen.citations.values()]).toContain("[2]");
  });
});
