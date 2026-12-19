import { describe, expect, it } from "vitest";
import { parseTemplate, startContentFor, templateBlocks, titlePageBlocks, type TemplateRead, type TitleField } from "./template";
import { readTemplate } from "./template-port";
import { helpDocumentOf } from "../../editor/left/chapter-help";

// Invented data only.
const labels: Record<TitleField, string> = { title: "Naslov", author: "Autor", mentor: "Mentor", course: "Kolegij", date: "Datum" };
const body = { version: 2, titlePage: ["title", "author"], sections: [{ title: "Uvod", hint: "Predstavite temu." }, { title: "Zaključak", hint: "" }], citationStyle: "fpzg" };

describe("parseTemplate", () => {
  it("accepts the contract's shape", () => expect(parseTemplate(body)?.version).toBe(2));
  it.each([
    ["wrong style", { ...body, citationStyle: "apa" }],
    ["unknown title field", { ...body, titlePage: ["title", "oib"] }],
    ["empty section title", { ...body, sections: [{ title: " ", hint: "" }] }],
    ["version 0", { ...body, version: 0 }],
    ["too many sections", { ...body, sections: Array.from({ length: 31 }, () => ({ title: "x", hint: "" })) }],
    ["not an object", null],
  ])("refuses %s", (_n, v) => expect(parseTemplate(v)).toBeNull());
});

describe("templateBlocks", () => {
  it("makes title lines, then a heading and a hint paragraph per section", () => {
    const blocks = templateBlocks(parseTemplate(body)!, labels);
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "paragraph", "heading", "paragraph", "heading", "paragraph"]);
    // Lekta's title-page order: the author above the title.
    expect(blocks.slice(0, 2).map((b) => b.content?.[0]?.text)).toEqual(["Autor: ", "Naslov: "]);
    expect(blocks[3]?.content?.[0]?.text).toBe("Predstavite temu.");
    expect(blocks[5]?.content).toBeUndefined();
  });

  // ED-PROTO-JEDNAKO (L7): the sections are chapters, so the writing help ("Sljedeći korak") counts them
  // instead of saying the work has none.
  it("puts each section at the chapter level the writing help reads", () => {
    const blocks = templateBlocks(parseTemplate(body)!, labels);
    expect(blocks.filter((b) => b.type === "heading").map((b) => b.attrs?.level)).toEqual([2, 2]);
    const help = helpDocumentOf({ type: "doc", content: blocks });
    expect(help.chapters.map((c) => c.title)).toEqual(["Uvod", "Zaključak"]);
  });
});

// ED-POCETNI-PAPIR: a work under a faculty template starts with its title page filled in from what the page knows.
describe("titlePageBlocks", () => {
  const all: TitleField[] = ["title", "author", "mentor", "course", "date"];
  const facts = { title: "Primjer naslova rada", author: "Ana Primjer", course: "Kolegij primjera", institution: "Primjer fakultet", kind: "Završni rad" };
  const texts = (blocks: readonly { content?: readonly { text: string }[] }[]) => blocks.map((b) => b.content?.[0]?.text ?? "");

  it("writes known values in the usual order and keeps the label where the value is not known", () => {
    expect(texts(titlePageBlocks(all, labels, facts))).toEqual([
      "Primjer fakultet", "Kolegij primjera", "Ana Primjer", "Primjer naslova rada", "Završni rad", "Mentor: ", "Datum: ",
    ]);
  });

  it("makes the title the work's heading 1 and centres every line", () => {
    const blocks = titlePageBlocks(all, labels, facts);
    expect(blocks.filter((b) => b.type === "heading").map((b) => b.attrs?.level)).toEqual([1]);
    expect(blocks.every((b) => b.attrs?.align === "center")).toBe(true);
  });

  it("writes the mentor after the label once known, and leaves the date for the hand-in", () => {
    const blocks = titlePageBlocks(["mentor", "date"], labels, { mentor: "prof. dr. sc. Primjer" });
    expect(texts(blocks)).toEqual(["Mentor: prof. dr. sc. Primjer", "Datum: "]);
  });

  it("writes only the fields the template asks for, and nothing when it asks for no title page", () => {
    expect(texts(titlePageBlocks(["title"], labels, { ...facts, institution: null, kind: null }))).toEqual(["Primjer naslova rada"]);
    expect(titlePageBlocks([], labels, facts)).toEqual([]);
  });

  it("treats blank values as unknown", () => {
    expect(texts(titlePageBlocks(["author"], labels, { author: "  ", institution: " " }))).toEqual(["Autor: "]);
  });

  it("reaches the sheet through startContentFor", async () => {
    const ready = async (): Promise<TemplateRead> => ({ kind: "ready", template: parseTemplate(body)! });
    const blocks = await startContentFor(ready, labels, facts)("a1");
    expect(texts(blocks!).slice(0, 4)).toEqual(["Primjer fakultet", "Ana Primjer", "Primjer naslova rada", "Završni rad"]);
  });
});

describe("readTemplate", () => {
  it("ready on 200", async () => expect((await readTemplate("a", (async () => ({ ok: true, status: 200, body })) as never)).kind).toBe("ready"));
  it("none on 404, the same for foreign and unknown", async () => expect(await readTemplate("a", (async () => ({ ok: false, status: 404 })) as never)).toEqual({ kind: "none" }));
  it("signedOut on 401, not unavailable", async () => expect(await readTemplate("a", (async () => ({ ok: false, status: 401 })) as never)).toEqual({ kind: "signedOut" }));
  it("unavailable, not none, on a server error, a throw or a wrong shape", async () => {
    expect((await readTemplate("a", (async () => ({ ok: false, status: 503 })) as never)).kind).toBe("unavailable");
    expect((await readTemplate("a", (async () => { throw new Error("x"); }) as never)).kind).toBe("unavailable");
    expect((await readTemplate("a", (async () => ({ ok: true, status: 200, body: {} })) as never)).kind).toBe("unavailable");
  });
});

describe("startContentFor (F4-V17-R01)", () => {
  const ready: TemplateRead = { kind: "ready", template: parseTemplate(body)! };
  const reading = (answer: TemplateRead) => startContentFor(async () => answer, labels);
  it("gives the skeleton blocks of a template that was read", async () => {
    const blocks = await reading(ready)("a");
    expect(blocks).toEqual(templateBlocks(parseTemplate(body)!, labels));
    expect(blocks?.[1]?.content?.[0]?.text).toBe("Naslov: ");
  });
  it.each([["none"], ["signedOut"], ["unavailable"]] as const)("gives nothing, never made-up text, for %s", async (kind) => {
    expect(await reading({ kind })("a")).toBeNull();
  });
  it("gives nothing when the read throws", async () => {
    expect(await startContentFor(async () => { throw new Error("x"); }, labels)("a")).toBeNull();
  });
  it("asks for the assignment it was given", async () => {
    const asked: string[] = [];
    await startContentFor(async (id) => { asked.push(id); return { kind: "none" }; }, labels)("zad-1");
    expect(asked).toEqual(["zad-1"]);
  });
});
