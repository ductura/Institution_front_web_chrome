// @vitest-environment jsdom
import { expect, it } from "vitest";
import { FIXTURE_V4, nid } from "../../../../../editor-core/src/document/document/fixture-v4";
import type { SourceId } from "../../../../../editor-core/src/document/document/schema";
import { buildTei } from "./tei";

const ns = "http://www.tei-c.org/ns/1.0";
const parse = (xml: string) => {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  expect(doc.documentElement.namespaceURI).toBe(ns);
  expect(doc.doctype).toBeNull();
  return doc;
};

it("keeps the mixed manuscript, not the editor identity, attachments or provenance", () => {
  const title = "Književnost <&> Žužul";
  const xml = buildTei(FIXTURE_V4, title, new Map());
  const doc = parse(xml);
  expect(doc.querySelector("titleStmt title")?.textContent).toBe(title);
  expect(doc.querySelector("body div head")?.textContent).toBe("Kućno kompostiranje");
  expect(doc.querySelector("hi hi")?.textContent).toBe("drugi");
  expect(doc.querySelector("seg")?.getAttribute("xml:lang")).toBe("en");
  expect(doc.querySelector("cell[cols='2']")?.textContent).toBe("Sintetični Grad");
  expect(doc.querySelectorAll("row[role=label] cell")).toHaveLength(3);
  expect(doc.querySelector("figure head")?.textContent).toBe("Kompostište u dvorištu");
  expect(doc.querySelector("code")?.textContent).toContain("\n    return");
  expect(doc.querySelectorAll("formula")).toHaveLength(2);
  expect(doc.querySelector("floatingText p")?.textContent).toContain("Svaki konačan");
  expect(doc.querySelector("pb")).not.toBeNull();
  expect(xml).not.toMatch(/[a-f0-9]{8}-[a-f0-9]{4}-|0{64}|Sintetični studij/);
});

it("uses internal references and only cited records, including citations in footnotes", () => {
  const sourceId = "private-source" as SourceId;
  const title = ']]><!DOCTYPE TEI><script>alert("&")</script>';
  const targetId = nid("private-heading");
  const xml = buildTei({
    sources: [{ id: sourceId, type: "book", title, year: 2026 }, { id: "unused" as SourceId, type: "web", title: "Private unused book" }],
    nodes: [
      { type: "heading", id: targetId, level: 2, children: [{ type: "text", marks: [], text: "Obala" }] },
      { type: "paragraph", id: nid("private-paragraph"), children: [
        { type: "text", text: title, marks: ["strike", { type: "link", href: "javascript:alert(1)" }] },
        { type: "footnote", text: "Navod", content: [
          { type: "text", text: "Navod", marks: ["italic"] },
          { type: "citation", sourceId, locator: "12–13" },
        ] },
        { type: "citation", sourceId },
        { type: "crossReference", targetId },
        { type: "crossReference", targetId: nid("orphan") },
      ] },
    ],
  }, title, new Map([[targetId, "Poglavlje 1"]]));
  const doc = parse(xml);
  expect(doc.querySelector("script")).toBeNull();
  expect(doc.querySelector("hi[rend=strike]")?.textContent).toBe(title);
  expect(doc.querySelectorAll("listBibl bibl")).toHaveLength(1);
  expect(doc.querySelector("bibl title")?.textContent).toBe(title);
  expect(doc.querySelectorAll('ref[target="#s1"]')).toHaveLength(2);
  expect(doc.querySelector("note[place=foot] ref seg[type=locator][subtype=page]")?.textContent).toBe("12–13");
  expect(doc.querySelector('ref[target="#b1"]')?.textContent).toBe("Poglavlje 1");
  expect(doc.querySelector('gap[reason="missingTarget"]')).not.toBeNull();
  expect(xml).not.toMatch(/private-|Private unused|javascript:|orphan/);
});

it("refuses characters outside XML 1.0", () => {
  expect(() => buildTei(FIXTURE_V4, "a\0b", new Map())).toThrow();
});

it("preserves mail links exactly in prose and notes without widening bibliography URLs", () => {
  const href = "mailto:autor+rad@primjer.invalid?subject=Upit%20o%20radu&body=%C4%8Citanje";
  const link = { type: "link", href } as const;
  const sourceId = "cited" as SourceId;
  const doc = parse(buildTei({
    sources: [{ id: sourceId, title: "Ogled", type: "web", url: href }],
    nodes: [{ id: nid("intro"), type: "paragraph", children: [
      { type: "text", text: "Autor & urednik", marks: [link] },
      { type: "footnote", text: "Kontakt", content: [{ type: "text", text: "Kontakt", marks: ["italic", link] }] },
      { type: "citation", sourceId },
      { type: "citation", sourceId: "missing" as SourceId },
    ] }],
  }, "", new Map()));
  expect(doc.querySelector("body p > ref")?.getAttribute("target")).toBe(href);
  expect(doc.querySelector("body p > ref")?.textContent).toBe("Autor & urednik");
  expect(doc.querySelector("note hi ref")?.getAttribute("target")).toBe(href);
  expect(doc.querySelector("listBibl bibl")?.textContent).toBe("Ogled");
  expect(doc.querySelector("listBibl ref")).toBeNull();
  expect(doc.querySelector('gap[reason="missingSource"]')).not.toBeNull();
});

it("retains the visible words when a manuscript link cannot be exported", () => {
  const rejected = [
    "mailto:", "mailto://user:pass@primjer.invalid", "mailto:a@b.invalid?subject=one%0D%0abcc:other",
    "mailto:a@b.invalid\n", "mailto:a@b.invalid?subject=%00", "mailto:" + "a".repeat(2042),
    "javascript:alert(1)", "https://user:pass@primjer.invalid",
  ];
  for (const href of rejected) {
    const doc = parse(buildTei({ nodes: [{ id: nid("intro"), type: "paragraph", children: [
      { type: "text", text: "Kontakt", marks: [{ type: "link", href }] },
    ] }] }, "", new Map()));
    expect(doc.querySelector("ref")).toBeNull();
    expect(doc.querySelector("body p")?.textContent).toBe("Kontakt");
  }
});

it("says which items of a checklist are ticked (ED-POB-120)", () => {
  const item = (n: string, fields: { checked?: boolean }) => ({ id: nid(n), type: "bulletItem" as const, children: [{ type: "text" as const, text: n, marks: [] }], ...fields });
  const doc = parse(buildTei({ nodes: [item("prva", { checked: true }), item("druga", { checked: false }), item("treca", {})] }, "", new Map()));
  expect([...doc.querySelectorAll("list > item")].map((node) => [node.textContent, node.getAttribute("n")]))
    .toEqual([["prva", "☒"], ["druga", "☐"], ["treca", null]]);
});
