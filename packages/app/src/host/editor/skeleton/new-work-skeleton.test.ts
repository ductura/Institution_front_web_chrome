// @vitest-environment jsdom
// WEB-KOSTUR-RADA: the new-work skeleton has every part of the profile, goes only into an empty work, in one step.
import { Editor } from "@tiptap/core";
import { Plugin, type Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { NO_OBSERVATION, sourceOfChange } from "@/editor";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { PROFILES, profileById } from "../../../../test-fakes/example-profiles";
import { type RuleProfile } from "../rules/profiles";
import { addMissingStructure, missingSections, applyNewWorkSkeleton, chapterTitles, isEmptyWork, newWorkSkeletonAvailability, skeletonHeadings, skeletonParts } from "./new-work-skeleton";

const made: Editor[] = [];
function v4(content: object[] = [{ type: "paragraph" }], editable = true): Editor {
  const e = new Editor({ element: document.createElement("div"), editable, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: { type: "doc", content } });
  made.push(e);
  return e;
}
afterEach(() => { while (made.length) made.pop()!.destroy(); });
const base: RuleProfile = { id: "x", unitId: "df", label: "Ogledni profil", status: "partial", workType: "seminar", sections: [], manualChecks: [], sources: [] };
const full = profileById("df-diplomski")!;

describe("chapterTitles", () => {
  it("gives Uvod, Razrada, Zaključak for a profile without chapters", () => {
    expect(chapterTitles(base)).toEqual(["Uvod", "Razrada", "Zaključak"]);
    expect(chapterTitles(null)).toEqual(["Uvod", "Razrada", "Zaključak"]);
  });
  it("keeps the profile's chapters, Uvod first and Zaključak last, and drops the parts the skeleton places itself", () => {
    expect(chapterTitles({ ...base, sections: ["zaključak", "metodologija", "izjava", "sadržaj", "literatura", "sažetak", "ključne riječi", "uvod", "uvod"] }))
      .toEqual(["Uvod", "Metodologija", "Zaključak"]);
  });
  it("adds a missing Uvod and Zaključak", () => {
    expect(chapterTitles({ ...base, sections: ["rezultati"] })).toEqual(["Uvod", "Rezultati", "Zaključak"]);
  });
});

describe("skeletonParts", () => {
  it("holds every part of the work in order for every invented profile", () => {
    for (const profile of PROFILES) {
      const heads = skeletonHeadings(profile);
      expect(heads[0]).toBe("[Naslov rada]");
      // FAK-21: a profile that asks for contents has its heading after the front matter, straight before the first chapter.
      const asks = profile.sections.includes("sadržaj");
      expect(heads.includes("Sadržaj")).toBe(asks);
      if (asks) expect(heads.indexOf("Sadržaj")).toBe(heads.indexOf("Uvod") - 1);
      expect(heads.slice(1, 3)).toEqual(["Izjava o samostalnoj izradi rada", "Sažetak"]);
      expect(heads).not.toContain("Summary");
      expect(heads.at(-1)).toBe("Literatura");
      expect(heads.indexOf("Uvod")).toBeGreaterThan(2);
      expect(heads.indexOf("Zaključak")).toBeLessThan(heads.indexOf("Literatura"));
    }
  });
  it("writes the key words as one block the checks and the rehearsal read, and no second cover", () => {
    const paragraphs = (profile: typeof full) => skeletonParts(profile).flatMap((p) => (p.type === "paragraph" ? [p.text] : []));
    const text = paragraphs({ ...full, sections: [...full.sections, "abstract"] });
    expect(text.filter((x) => /^Ključne riječi: /u.test(x))).toHaveLength(1);
    expect(text.filter((x) => /^Keywords: /u.test(x))).toHaveLength(1);
    expect(paragraphs(full).filter((x) => /^Keywords: /u.test(x))).toHaveLength(0);
    expect(skeletonHeadings(full)).not.toContain("Naslovnica");
  });
});

describe("filtered skeleton transactions", () => {
  it.each(["new", "missing"])("reports a refused %s structure and applies only the retry", (mode) => {
    const nodeId = "00000000-0000-4000-8000-000000000001";
    const e = v4([{
      type: "paragraph", attrs: { nodeId },
      content: mode === "new" ? [] : [{ type: "text", text: "Postojeći odlomak." }],
    }]);
    const before = e.state.doc;
    let blocked = true;
    e.registerPlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged || !blocked }));
    const apply = () => mode === "new" ? applyNewWorkSkeleton(e, full) : addMissingStructure(e, full, ["literature"]);
    expect(apply()).toBeNull();
    expect(e.state.doc).toBe(before);
    expect(e.can().undo()).toBe(false);

    blocked = false;
    expect(apply()).toBe(mode === "new" ? skeletonParts(full).length : 1);
    const doc = e.state.doc;
    const ids = doc.content.content.map((node) => node.attrs.nodeId);
    expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(doc.childCount);
    if (mode === "new") {
      expect(doc.childCount).toBe(skeletonParts(full).length);
      expect(missingSections(doc, full)).toEqual([]);
    } else {
      expect(doc.child(0).eq(before.child(0))).toBe(true);
      expect(ids[0]).toBe(nodeId);
      expect(doc.child(1).textContent).toBe("Literatura");
    }
    expect(e.commands.undo()).toBe(true);
    expect(e.state.doc.eq(before)).toBe(true);
  });
});

describe("applyNewWorkSkeleton", () => {
  it("fills an empty work in one step, as the application's own change", () => {
    const e = v4();
    const seen: Transaction[] = [];
    e.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    const n = applyNewWorkSkeleton(e, full);
    expect(n).toBeGreaterThan(10);
    expect(seen).toHaveLength(1);
    expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBeNull();
    const types = e.getJSON().content!.map((c) => c.type);
    expect(types).toContain("pageBreak");
    expect(e.getJSON().content![0]).toMatchObject({ type: "heading", attrs: { level: 1 } });
    expect(isEmptyWork(e.state.doc)).toBe(false);
  });
  it("refuses a work that has text, even one letter", () => {
    const e = v4([{ type: "paragraph", content: [{ type: "text", text: "a" }] }]);
    const before = e.state.doc;
    expect(applyNewWorkSkeleton(e, full)).toBeNull();
    expect(e.state.doc).toBe(before);
    expect(newWorkSkeletonAvailability(e)).toEqual({ enabled: false, reason: "Kostur se umeće samo u prazan rad." });
  });
  it("refuses a second run and a read-only work", () => {
    const e = v4();
    expect(applyNewWorkSkeleton(e, null)).not.toBeNull();
    expect(applyNewWorkSkeleton(e, null)).toBeNull();
    const ro = v4([{ type: "paragraph" }], false);
    expect(applyNewWorkSkeleton(ro, null)).toBeNull();
    expect(newWorkSkeletonAvailability(ro).enabled).toBe(false);
  });
  it("still works in a v3 work that has no page break", () => {
    const e = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{ type: "paragraph" }] } });
    made.push(e);
    expect(applyNewWorkSkeleton(e, base)).toBeGreaterThan(8);
    expect(e.getJSON().content!.some((c) => c.type === "pageBreak")).toBe(false);
  });
  it("is available on a missing editor (the dialog opens only with one)", () => {
    expect(newWorkSkeletonAvailability(null)).toEqual({ enabled: true });
    expect(applyNewWorkSkeleton(null, full)).toBeNull();
  });
});

describe("declaration and the parts dialog", () => {
  it("is where Dijelovi rada reads it: level 2, own title, straight after the level 1 title", async () => {
    const { workPartPositions } = await import("@/components/editor/parts/work-parts-document");
    const e = v4();
    applyNewWorkSkeleton(e, full);
    expect(workPartPositions(e.state.doc).declaration).toBeDefined();
    expect(workPartPositions(e.state.doc).declaration!.from).toBe(e.state.doc.firstChild!.nodeSize);
  });
  it("can be rewritten through Dijelovi rada (no page break inside the declaration section)", async () => {
    const { readWorkParts, writeWorkParts } = await import("@/components/editor/parts/work-parts-document");
    const e = v4();
    applyNewWorkSkeleton(e, full);
    const display = { abbreviations: false, romanNumerals: false, endnotes: false, index: false };
    const value = readWorkParts(e.state.doc, display)!;
    expect(value.declaration.enabled).toBe(true);
    const tr = e.state.tr;
    expect(writeWorkParts(tr, { ...value, declaration: { enabled: true, text: "Moja izjava." } })).toBe(true);
    e.view.dispatch(tr);
    expect(readWorkParts(e.state.doc, display)!.declaration.text).toBe("Moja izjava.");
    // Title page, and the page of the contents (FAK-21); none inside the declaration.
    expect(e.getJSON().content!.filter((c) => c.type === "pageBreak")).toHaveLength(2);
  });
});

describe("what the rest of the editor reads", () => {
  it("keeps the English part as Summary for the rehearsal and the key words in the checked form", async () => {
    const { readRehearsal } = await import("@/components/editor/submission-rehearsal/rehearsal-model");
    const e = v4();
    applyNewWorkSkeleton(e, { ...full, sections: [...full.sections, "abstract"] });
    const read = readRehearsal(e.state.doc, null);
    expect(read.summary).toBeDefined();
    expect(read.abstract).toBeDefined();
    expect(read.keywords).toBeDefined();
  });
});

describe("addMissingStructure (ED-OGL-4)", () => {
  const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
  const head = (text: string, level = 2) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
  const titles = (e: Editor) => { const out: string[] = []; e.state.doc.forEach((n) => { if (n.type.name === "heading") out.push(n.textContent); }); return out; };

  it("adds only the headings a work lacks, in the skeleton's order, and leaves its paragraphs alone", () => {
    const e = v4([head("Moj naslov", 1), head("Uvod"), para("Ogledni uvodni tekst."), head("Zaključak"), para("Ogledni kraj.")]);
    const added = addMissingStructure(e, base);
    expect(added).toBeGreaterThan(0);
    const heads = titles(e);
    expect(heads.filter((h) => h === "Uvod")).toHaveLength(1);
    expect(heads.filter((h) => h === "Zaključak")).toHaveLength(1);
    expect(heads.indexOf("Razrada")).toBeGreaterThan(heads.indexOf("Uvod"));
    expect(heads.indexOf("Razrada")).toBeLessThan(heads.indexOf("Zaključak"));
    expect(heads.at(-1)).toBe("Literatura");
    expect(e.getText()).toContain("Ogledni uvodni tekst.");
    expect(e.getText()).toContain("Ogledni kraj.");
  });
  it("adds nothing the second time", () => {
    const e = v4([head("Moj naslov", 1), para("Tekst.")]);
    expect(addMissingStructure(e, base)).toBeGreaterThan(0);
    const once = JSON.stringify(e.getJSON());
    expect(addMissingStructure(e, base)).toBe(0);
    expect(JSON.stringify(e.getJSON())).toBe(once);
    expect(missingSections(e.state.doc, base)).toEqual([]);
  });
  it("adds only the selected sections and refuses a read-only work", () => {
    const e = v4([head("Moj naslov", 1), para("Tekst.")]);
    expect(addMissingStructure(e, base, ["literature"])).toBe(1);
    expect(titles(e)).toEqual(["Moj naslov", "Literatura"]);
    const locked = v4([{ type: "paragraph" }], false);
    expect(addMissingStructure(locked, base)).toBeNull();
  });
});
describe("technical report template (EF-223)", () => {
  it("makes the title and four sections with hints, whatever the profile", () => {
    for (const profile of [null, full]) {
      expect(skeletonHeadings(profile, "technical")).toEqual(["[Naslov rada]", "Problem", "Rješenje", "Provjera", "Ograničenja"]);
      const parts = skeletonParts(profile, "technical");
      expect(parts.filter((p) => p.type === "paragraph")).toHaveLength(4);
    }
  });
  it("inserts it into an empty work, each section followed by its hint", () => {
    const editor = v4();
    expect(applyNewWorkSkeleton(editor, full, "technical")).toBe(9);
    const blocks: string[] = [];
    editor.state.doc.forEach((n) => { blocks.push(`${n.type.name}:${n.textContent}`); });
    expect(blocks.slice(0, 3)).toEqual(["heading:[Naslov rada]", "heading:Problem", "paragraph:[Koji problem rješavate, za koga i zašto je važan.]"]);
    expect(blocks).toHaveLength(9);
  });
});

// ED-NOV-06, ED-NOV-07
describe("the templates that do not follow the profile", () => {
  it("gives a work of articles a chapter for each with its four empty fields", () => {
    expect(skeletonHeadings(full, "articles")).toEqual(["[Naslov rada]", "Uvod", "Članak 1", "Članak 2", "Zajednička rasprava", "Zaključak", "Literatura"]);
    const texts = skeletonParts(null, "articles").flatMap((part) => (part.type === "paragraph" ? [part.text] : []));
    for (const field of ["Status objave:", "Moj udio:", "Dopuštenje izdavača:", "CRediT izjava:"]) expect(texts.filter((x) => x.startsWith(field))).toHaveLength(2);
  });

  it("puts a case report with its timeline, consent statement and headed abstract into an empty work", () => {
    const editor = v4();
    expect(applyNewWorkSkeleton(editor, null, "case")).toBe(skeletonParts(null, "case").length);
    const tables = (editor.getJSON().content ?? []).filter((node) => node.type === "table");
    expect(tables.map((node) => node.attrs?.rows?.[0])).toEqual([["Datum", "Događaj"]]);
    const text = editor.state.doc.textContent;
    for (const part of ["Izjava o pristanku", "Uvod: [", "Prikaz: [", "Zaključak: ["]) expect(text).toContain(part);
  });
});
