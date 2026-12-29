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
