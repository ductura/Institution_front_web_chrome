import { describe, expect, it } from "vitest";
import { chapterBlocks, parseTemplate, startContentFor, templateBlocks, type TemplateRead, type TitleField } from "./template";
import { readTemplate } from "./template-port";
import { helpDocumentOf } from "../../editor/left/chapter-help";

// Invented data only.
const labels: Record<TitleField, string> = { title: "Naslov", author: "Autor", mentor: "Mentor", course: "Kolegij", date: "Datum" };
const body = { version: 2, titlePage: ["title", "author"], sections: [{ title: "Uvod", hint: "Predstavite temu." }, { title: "Zaključak", hint: "" }], citationStyle: "fpzg" };

describe("parseTemplate", () => {
  it.each(["apa","chicago","ieee","vancouver","fusnote"])("keeps %s",citationStyle=>expect(parseTemplate({...body,citationStyle})?.citationStyle).toBe(citationStyle));
  it.each(["harvard", "iso690"])("reads %s from a frozen template", citationStyle => {
    expect(parseTemplate({ ...body, citationStyle })?.citationStyle).toBe(citationStyle);
  });
  it("accepts the contract's shape", () => expect(parseTemplate(body)?.version).toBe(2));
  it.each([
    ["wrong style", { ...body, citationStyle: "unknown" }],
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
    expect(blocks[0]?.content?.[0]?.text).toBe("Naslov: ");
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
  const reading = (answer: TemplateRead) => startContentFor(async () => answer);
  it("gives the skeleton blocks of a template that was read", async () => {
    const blocks = await reading(ready)("a");
    // ED-POCETNI-PAPIR: chapters only. The title page is the paged cover, so the body gets no "Naslov: " line
    // and no title heading that would take chapter number 1 and enter the contents.
    expect(blocks).toEqual(chapterBlocks(parseTemplate(body)!));
    expect(blocks?.map((b) => b.content?.[0]?.text ?? "")).toEqual(["Uvod", "Predstavite temu.", "Zaključak", ""]);
    expect(helpDocumentOf({ type: "doc", content: [...blocks!] }).chapters.map((c) => c.title)).toEqual(["Uvod", "Zaključak"]);
  });
  it.each([["none"], ["signedOut"], ["unavailable"]] as const)("gives nothing, never made-up text, for %s", async (kind) => {
    expect(await reading({ kind })("a")).toBeNull();
  });
  it("gives nothing when the read throws", async () => {
    expect(await startContentFor(async () => { throw new Error("x"); })("a")).toBeNull();
  });
  it("asks for the assignment it was given", async () => {
    const asked: string[] = [];
    await startContentFor(async (id) => { asked.push(id); return { kind: "none" }; })("zad-1");
    expect(asked).toEqual(["zad-1"]);
  });
});
