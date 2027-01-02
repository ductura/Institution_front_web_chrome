import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { knownCheckIds, runChecks, sentencesOf, withAdvice } from "./checks";
import { digestOf } from "./digest";
import { ignore, kindCounts, kindsOff, readIgnored, restore, splitIgnored, toggleKind, writeIgnored } from "./ignored";
import { emptyCells, findingRange, readReviewDoc, reviewDocOf, type BlockInput } from "./model";
import { inScope, validScope } from "./scope";
import { readRehearsal } from "../submission-rehearsal/rehearsal-model";
import type { Finding } from "./checks";
import { byEffort } from "./view";
import { numbersWithoutSource } from "../../../../packages/app/src/host/editor/right/pregled-tools";
import { detailOf, digestText, rowsOf, summaryLine } from "./view";

const h = (text: string, level = 1, id = `h-${text}`): BlockInput => ({ kind: "heading", text, level, id });
const p = (text: string, id: string, citations = 0): BlockInput => ({ kind: "paragraph", text, id, citations });
const words = (n: number) => Array.from({ length: n }, (_, i) => `riječ${"abcdefghij"[i % 10]}`).join(" ");

const work = reviewDocOf([
  h("Uvod"), p("Cilj rada je opisati kućno kompostiranje u oglednom gradu i pokazati kako ga uvesti u svako kućanstvo.", "u1"),
  h("Analiza"),
  h("Podaci", 2),
  p("U gradu živi 12 000 stanovnika i 40% njih kompostira.", "a1"),
  p("Kompostiranje je uvijek najbolje rješenje.  Mislim da je to jasno ,jer je ovo super.", "a2"),
  h("Zaključak"),
  p("Analiza je pokazala da H1 vrijedi. Druga rečenica je ovdje. Treća se ne prikazuje.", "z1"),
]);

describe("which checks run", () => {
  it("drops ids this build does not know and runs all when no list was read", () => {
    expect(knownCheckIds(["num", "nepoznato", "long"])).toEqual(["num", "long"]);
    expect(runChecks(work, null).length).toBeGreaterThan(0);
    expect(runChecks(work, []).length).toBe(0);
    expect(runChecks(work, ["nepoznato"]).length).toBe(0);
  });

  it("WEB-LEKTA-SAVJETI: Lekta's advice runs only when a list names it; Pregled's list (withAdvice) always does", () => {
    const doc = reviewDocOf([
      { kind: "heading", text: "Uvod", level: 1 },
      { kind: "paragraph", text: "Razgovarali smo sa autorom knjige." },
      { kind: "paragraph", text: "Više na https://primjer.hr/stranica u tekstu." },
    ]);
    const advice = (list: readonly string[] | null) => runChecks(doc, list).filter((f) => ["lang", "numcons", "cite"].includes(f.kind));
    // Not by default: Proba predaje, Upute and Brojke bez izvora call runChecks with the server's list or null.
    expect(advice(null)).toEqual([]);
    expect(advice(["num"])).toEqual([]);
    for (const enabled of [null, ["num"]]) {
      const found = advice(withAdvice(enabled));
      expect(found.some((f) => f.kind === "lang" && f.block === 1), String(enabled)).toBe(true);
      expect(found.some((f) => f.kind === "cite" && f.block === 2), String(enabled)).toBe(true);
    }
    expect(withAdvice([])).toEqual([]);
    expect(withAdvice(["num", "lang"])).toEqual(["num", "lang", "numcons", "cite", "a11y"]);
    const lang = advice(withAdvice(["num"]))[0]!;
    expect(lang.severity).toBe("advisory");
    expect(detailOf(lang)).toMatch(/^Savjet: .*„s”/u);
    // The student can still switch a kind off ("Ne javljaj ovu vrstu").
    const off = toggleKind([], "lang");
    expect(splitIgnored(advice(withAdvice(["num"])), off).open.some((f) => f.kind === "lang")).toBe(false);
  });

  it("runs only the enabled kinds", () => {
    const kinds = new Set(runChecks(work, ["num", "colloq"]).map((f) => f.kind));
    expect([...kinds].sort()).toEqual(["colloq", "num"]);
  });
});

describe("the checks", () => {
  const only = (id: string, inputs: BlockInput[]) => runChecks(reviewDocOf(inputs), [id]);

  it("finds a number without a citation, not one with a citation or a year", () => {
    expect(only("num", [p("Prihod je bio 40% veći.", "a")])).toHaveLength(1);
    expect(only("num", [{ kind: "paragraph", text: "Prihod je bio 40% veći.\uFFFC", id: "a", citations: 1 }])).toHaveLength(0);
    expect(only("num", [p("Prihod je bio 40% veći (Autor 2020: 12).", "a")])).toHaveLength(0);
    expect(only("num", [p("Godine 1999. dogodilo se ovo.", "a")])).toHaveLength(0);
    expect(only("num", [p("Prihod je 40% veći. Isto vrijedi za sljedeće.", "a")])).toHaveLength(0);
    expect(only("num", [{ kind: "quote", text: "Prihod je 40% veći.", id: "q" }])).toHaveLength(0);
  });

  it("finds a long sentence and a short paragraph", () => {
    expect(only("long", [p(`${words(45)}.`, "a")])).toHaveLength(1);
    expect(only("long", [p(`${words(10)}.`, "a")])).toHaveLength(0);
    expect(only("short", [p("Kratko.", "a")])).toHaveLength(1);
    expect(only("short", [p(words(20), "a")])).toHaveLength(0);
  });

  it("finds colloquial, absolute and first person words as whole words only", () => {
    expect(only("colloq", [p("To je super ideja.", "a")])).toHaveLength(1);
    expect(only("colloq", [p("Superiorna analiza.", "a")])).toHaveLength(0);
    expect(only("absolute", [p("To je uvijek tako.", "a")])).toHaveLength(1);
    const first = only("first", [p("Mislim da je tako.", "a")]);
    expect(first).toHaveLength(1);
    expect(detailOf(first[0]!)).toBe("Provjerite dopuštaju li upute Vašeg kolegija prvo lice („Mislim”).");
  });

  it("finds three passives in a row", () => {
    expect(only("passive", [p("Podatak je prikupljen. Uzorak je odabran. Tekst je napisan.", "a")])).toHaveLength(1);
    expect(only("passive", [p("Podatak je prikupljen. Uzorak je odabran.", "a")])).toHaveLength(0);
  });

  it("finds marks left for later as required, everything else as advice", () => {
    const found = runChecks(reviewDocOf([p("Navod [?] je ostavljen. To je super.", "a")]), null);
    expect(found.find((f) => f.kind === "hole")?.severity).toBe("required");
    expect(found.filter((f) => f.kind !== "hole").every((f) => f.severity === "advisory")).toBe(true);
  });

  it("finds small writing slips", () => {
    const notes = only("fix", [p("Dva  razmaka ,zarez i \"ravni\" navodnici.", "a")]).map((f) => f.note);
    expect(notes).toEqual(expect.arrayContaining(["spaces", "before", "after", "quotes"]));
    expect(only("fix", [p("Sve je uredno, kako treba.", "a")])).toHaveLength(0);
  });

  it("finds references to chapters that do not exist and structure problems", () => {
    const doc = reviewDocOf([h("Uvod"), p("Vidi poglavlje 7.2 za više. U prethodnom poglavlju se vidi.", "u"), h("Rad"), h("Jedini", 2), h("Zaključak", 1)]);
    const notes = runChecks(doc, ["ref", "str"]).map((f) => `${f.kind}:${f.note}`);
    expect(notes).toEqual(expect.arrayContaining(["ref:missing:7.2", "ref:first", "str:single", "str:empty"]));
  });

  it("ED-POB-23: a faculty profile with its own abstract limit applies it, in the language of the heading", () => {
    const run = (title: string, words: number, abstractMax: { hr: number | null; en: number | null } | null) =>
      runChecks(reviewDocOf([h(title), p("riječ ".repeat(words).trim(), "a")]), ["str"], { abstractMax })
        .filter((f) => f.note?.startsWith("abstract")).map((f) => [f.note, detailOf(f)]);
    const limits = { hr: 250, en: 350 };
    expect(run("Sažetak", 260, limits)).toEqual([["abstractOver:260/250", "Sažetak ima 260 riječi; pravilo fakulteta dopušta najviše 250."]]);
    expect(run("Abstract", 260, limits)).toEqual([]);
    expect(run("Sažetak", 320, { hr: 400, en: null })).toEqual([]);
    expect(run("Sažetak", 100, limits)).toEqual([["abstractUnder:100", "Sažetak ima 100 riječi; očekuje se najmanje 150."]]);
    // A limit at or below the default minimum leaves no floor of ours; a language without a limit keeps the default range.
    expect(run("Sažetak", 120, { hr: 150, en: null })).toEqual([]);
    expect(run("Abstract", 301, { hr: 150, en: null }).map(([note]) => note)).toEqual(["abstractLong:301"]);
    expect(run("Sažetak", 301, null).map(([note]) => note)).toEqual(["abstractLong:301"]);
  });

  it("ED-CIJELI B41: names a missing introduction and conclusion and a chapter with text and no citation", () => {
    const notes = (inputs: BlockInput[]) => runChecks(reviewDocOf(inputs), ["str"]).map((f) => f.note);
    expect(notes([h("Analiza"), p("Tekst bez navoda u poglavlju.", "a")])).toEqual(expect.arrayContaining(["noIntro", "noConclusion", "noCite"]));
    expect(notes([h("Uvod"), p("Tekst.", "u"), h("Analiza"), p("Tekst s navodom.", "a", 1), h("Zaključak"), p("Kraj.", "z")])).toEqual([]);
    expect(notes([])).toEqual([]);
  });

  it("ED-CIJELI B41: scope against the task range, abstract and keyword counts", () => {
    const base = [h("Uvod"), p(words(10), "u", 1), h("Zaključak"), p(words(10), "z", 1)];
    const run = (inputs: BlockInput[], range: { min: number | null; max: number | null } | null) => {
      const found = runChecks(reviewDocOf(inputs), ["str"], { wordRange: range });
      return found.map((f) => detailOf(f));
    };
    expect(run(base, { min: 100, max: null })).toEqual([expect.stringContaining("Rad ima 78 riječi manje")]);
    expect(run(base, { min: null, max: 15 })).toEqual([expect.stringContaining("više od zadanog")]);
    expect(run(base, { min: 10, max: 500 })).toEqual([]);
    expect(run(base, null)).toEqual([]);
    expect(run([h("Sažetak"), p(words(20), "s", 1), ...base], null)).toEqual([expect.stringContaining("Sažetak ima 20 riječi")]);
    expect(run([...base, p("Ključne riječi: a, b", "k")], null)).toEqual([expect.stringContaining("Ključnih riječi je 2")]);
    expect(run([...base, p("Ključne riječi: a, b, c", "k")], null)).toEqual([]);
    const hr = p("Ključne riječi: a, b, c", "k");
    expect(run([...base, hr, p("Keywords: a, b, c, d", "e")], null)).toEqual([expect.stringContaining("Hrvatskih ključnih riječi je 3, a engleskih 4")]);
    expect(run([...base, hr, p("Keywords: a; b; c", "e")], null)).toEqual([]);
    expect(run([...base, p("Keywords: a, b, c, d", "e")], null)).toEqual([]);
    expect(run([...base, hr, p("Keywords: a, b", "e")], null)).toHaveLength(2);
    const fig = (titled: boolean): BlockInput => ({ kind: "other", text: "", id: "t1", figure: { kind: "table", titled, sourced: true } });
    expect(run([...base, fig(false)], null)).toEqual([expect.stringContaining("Tablica nema naslov")]);
    expect(run([...base, fig(true)], null)).toEqual([]);
  });

  it("IDE-R11: a table without a source and with empty cells is advice, remembered apart for each table", () => {
    const table = (title: string, sourced: boolean, empty: number): BlockInput =>
      ({ kind: "other", text: "", id: `t-${title}`, figure: { kind: "table", titled: title !== "", title, sourced, empty } });
    const image: BlockInput = { kind: "other", text: "", id: "i1", figure: { kind: "image", titled: true, sourced: false } };
    const run = (...figures: BlockInput[]) => runChecks(reviewDocOf([p("Uvodni tekst.", "u"), ...figures]), ["str"]);
    const both = run(table("Broj putnika", false, 2));
    expect(rowsOf(both).map((row) => [row.severity, row.title, row.detail])).toEqual([
      ["advisory", "Tablica", expect.stringContaining("Broj putnika — Tablica nema izvor")],
      ["advisory", "Tablica", expect.stringContaining("Broj putnika — Praznih ćelija: 2.")],
    ]);
    expect(run(table("Broj putnika", true, 0), image).map((finding) => finding.note)).toEqual(["imageSource"]);
    // "Nije greška" on one finding leaves the other one, and the same finding of another table, in the list.
    const two = run(table("Broj putnika", false, 2), table("Broj vozila", false, 0));
    const left = splitIgnored(two, ignore([], two[0]!.key));
    expect(left.open.map((f) => [f.blockId, f.note])).toEqual([["t-Broj putnika", "emptyCells:2"], ["t-Broj vozila", "noSource"]]);
  });

  it("IDE-R11: counts neither covered cells nor the first cell of a heading row as empty", () => {
    const rows = [["", "2024."], ["Zagreb", " "], ["Spojeno", ""]];
    expect(emptyCells({ rows, header: true })).toBe(2);
    expect(emptyCells({ rows, header: false })).toBe(3);
    expect(emptyCells({ rows, header: true, merges: [{ row: 2, column: 0, rowSpan: 1, columnSpan: 2 }] })).toBe(1);
  });

  it("ED-CIJELI D60: finds a claim without a source, an undefined term, a bare abbreviation and a missing transition", () => {
    expect(only("claim", [p("Istraživanja pokazuju da je tako.", "a")])).toHaveLength(1);
    expect(only("claim", [p("Istraživanja pokazuju da je tako (Autor 2020).", "a")])).toHaveLength(0);
    expect(only("term", [p("To je tzv. „kružna ekonomija” u praksi.", "a")])).toHaveLength(1);
    expect(only("term", [p("„Kružna ekonomija”, odnosno ponovna uporaba, je cilj.", "a")])).toHaveLength(0);
    expect(only("abbr", [p("Zakon ZGO vrijedi.", "a")])).toHaveLength(1);
    expect(only("abbr", [p("Zakon o gradnji (ZGO) vrijedi. ZGO se primjenjuje.", "a")])).toHaveLength(0);
    expect(only("abbr", [p("Članice EU slažu se.", "a")])).toHaveLength(0);
    const away = reviewDocOf([h("Uvod"), p("Kompostiranje donosi koristi kućanstvima jer smanjuje količinu otpada koji svakodnevno završava na odlagalištu izvan grada.", "a"), p("Turistička ponuda obalnih mjesta zadnjih godina raste zahvaljujući novim hotelima, restoranima i brojnim sportskim sadržajima.", "b")]);
    expect(runChecks(away, ["trans"])).toHaveLength(1);
    const linked = reviewDocOf([h("Uvod"), p("Kompostiranje donosi koristi kućanstvima jer smanjuje količinu otpada koji svakodnevno završava na odlagalištu izvan grada.", "a"), p("Također, kompostiranje postupno mijenja navike stanovnika, a ujedno i njihov odnos prema svakodnevnom otpadu.", "b")]);
    expect(runChecks(linked, ["trans"])).toHaveLength(0);
  });

  it("ED-CIJELI D65: flags a table or figure mentioned before the one before it", () => {
    const doc = reviewDocOf([h("Uvod"), p("Vidi Tablicu 1. Zatim Tablica 3 i Slika 1.", "a")]);
    const notes = runChecks(doc, ["ref"]).map((f) => f.note);
    expect(notes).toEqual(["order:table:3"]);
    expect(detailOf(runChecks(doc, ["ref"])[0]!)).toBe("Tablica 3 spomenuta je prije prethodne tablice.");
  });

  it("gives every finding a stable id that does not depend on an index of the list", () => {
    const first = runChecks(work, null);
    expect(new Set(first.map((f) => f.id)).size).toBe(first.length);
    expect(runChecks(work, null).map((f) => f.id)).toEqual(first.map((f) => f.id));
  });
});

describe("scope", () => {
  const all = runChecks(work, null);
  it("keeps the findings of the whole work or of one chapter with its subchapters", () => {
    const analysis = work.chapters.find((c) => c.title === "Analiza")!;
    const inAnalysis = all.filter((f) => inScope(work, { kind: "chapter", id: analysis.id! }, f));
    expect(inAnalysis.length).toBeGreaterThan(0);
    expect(inAnalysis.length).toBeLessThan(all.length);
    expect(inAnalysis.every((f) => f.blockId === "a1" || f.blockId === "a2" || f.blockId === "h-Podaci" || f.blockId === "h-Analiza")).toBe(true);
    expect(all.every((f) => inScope(work, { kind: "all" }, f))).toBe(true);
  });

  it("falls back to the whole work when the chapter is gone", () => {
    expect(validScope(work, { kind: "chapter", id: "nema" })).toEqual({ kind: "all" });
  });
});

describe("ignored findings", () => {
  const all = runChecks(work, null);
  it("hides a marked finding and brings it back", () => {
    const key = all[0]!.key;
    const marked = ignore([], key);
    expect(splitIgnored(all, marked).open).not.toContainEqual(expect.objectContaining({ key }));
    expect(splitIgnored(all, marked).ignored.map((f) => f.key)).toContain(key);
    expect(splitIgnored(all, restore(marked, key)).ignored).toHaveLength(0);
    expect(ignore(marked, key)).toEqual(marked);
  });

  it("keeps the mark per work and survives broken storage", () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    writeIgnored(storage, "w1", ["a|b"]);
    expect(readIgnored(storage, "w1")).toEqual(["a|b"]);
    expect(readIgnored(storage, "w2")).toEqual([]);
    mem.set("ductura.pregled.zanemareno.v1.w3", "{pokvareno");
    expect(readIgnored(storage, "w3")).toEqual([]);
    expect(readIgnored(null, "w1")).toEqual([]);
    expect(() => writeIgnored({ setItem: () => { throw new Error("full"); } }, "w1", ["x"])).not.toThrow();
  });

  it("switches a whole kind off and on again, but never a mark left for later (ED-123)", () => {
    const kind = all.find((f) => f.kind !== "hole")!.kind;
    const off = toggleKind([], kind);
    expect(kindsOff(off)).toEqual([kind]);
    const split = splitIgnored(all, off);
    expect(split.open.some((f) => f.kind === kind)).toBe(false);
    expect(split.ignored.some((f) => f.kind === kind)).toBe(false);
    expect(splitIgnored(all, toggleKind(off, kind)).open).toEqual(all);
    expect(toggleKind([], "hole")).toEqual([]);
    expect(kindsOff(["kind:hole"])).toEqual([]);
    expect(kindCounts(all).map((row) => row.kind)).toContain(kind);
    expect(kindCounts(all).some((row) => row.kind === "hole")).toBe(false);
    const n = kindCounts(all).reduce((sum, row) => sum + row.n, 0);
    expect(n).toBe(all.filter((f) => f.kind !== "hole").length);
  });
});

describe("the summary follows the text", () => {
  const before = digestOf(work, runChecks(work, null));
  it("reads title, structure, hypotheses and the start of the conclusion", () => {
    expect(before.title).toBe("Uvod");
    expect(before.rows.map((r) => r.number)).toEqual(["1", "2", "2.1", "3"]);
    expect(before.hypotheses).toEqual(["H1"]);
    expect(before.conclusion).toBe("Analiza je pokazala da H1 vrijedi. Druga rečenica je ovdje.");
  });

  it("counts each block in one row only, so rows add up to the work", () => {
    const doc = reviewDocOf([h("Rad"), p("Dvije riječi.", "a", 0), h("Dio", 2), p("Dvije riječi.", "b", 1)]);
    const digest = digestOf(doc, []);
    expect(digest.rows.map((r) => [r.words, r.citations])).toEqual([[2, 0], [2, 1]]);
    expect(digest.rows.reduce((n, r) => n + r.words, 0)).toBe(digest.words);
    expect(digest.rows.reduce((n, r) => n + r.citations, 0)).toBe(digest.citations);
  });

  it("changes when the text changes", () => {
    const edited = reviewDocOf([h("Uvod"), p("Kratko.", "u1"), h("Zaključak"), p("Nema više.", "z1")]);
    const after = digestOf(edited, runChecks(edited, null));
    expect(after.words).toBeLessThan(before.words);
    expect(after.hypotheses).toEqual([]);
    expect(after.conclusion).toBe("Nema više.");
    expect(after.rows).toHaveLength(2);
  });

  it("counts only the findings the student has not marked", () => {
    const found = runChecks(work, null);
    const { open } = splitIgnored(found, [found[0]!.key]);
    expect(digestOf(work, open).open).toBe(open.length);
    expect(open.length).toBeLessThan(found.length);
  });

  it("is plain text with every part", () => {
    const text = digestText(before, { question: "Kako uvesti kompostiranje?", wordRange: { min: 100, max: 200 } });
    expect(text).toContain("Kako uvesti kompostiranje?");
    expect(text).toContain("traži se 100 do 200");
    expect(text).toContain("H1");
    expect(digestText(digestOf(reviewDocOf([]), []))).toContain("nije upisano");
  });
});

describe("the list rows", () => {
  it("shows advice as advice and says what was found", () => {
    const rows = rowsOf(runChecks(work, null));
    expect(rows.some((r) => r.severity === "advisory")).toBe(true);
    expect(rows.every((r) => r.title !== "" && (r.detail ?? "") !== "" && r.actions.length === 2)).toBe(true);
    expect(runChecks(work, null).every((f) => detailOf(f) !== "")).toBe(true);
  });

  it("counts in the scope", () => {
    expect(summaryLine(0, false)).toBe("Nema napomena u tekstu.");
    expect(summaryLine(3, true)).toBe("3 za pogledati u ovom poglavlju.");
    expect(sentencesOf("Prva. Druga? Treća!")).toHaveLength(3);
  });
});

describe("reading the editor document", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "block+" },
      text: { group: "inline" },
      citation: { group: "inline", inline: true, atom: true },
      image: { group: "block", atom: true, attrs: { nodeId: {}, title: { default: null }, source: { default: null } } },
      heading: { group: "block", content: "inline*", attrs: { level: { default: 1 }, nodeId: { default: null } } },
      paragraph: { group: "block", content: "inline*", attrs: { nodeId: { default: null } } },
    },
  });
  it("OC-343: advises on each missing image source independently, without making a rights decision", () => {
    const image = (nodeId: string, source: string | null, title = "Potok") => schema.node("image", { nodeId, source, title });
    const doc = schema.node("doc", null, [
      image("a", null), image("b", "   ", ""), image("c", "Vlastita fotografija"), image("d", "Arhiv"),
    ]);
    const model = readReviewDoc(doc);
    const findings = runChecks(model, ["str"]);
    const sources = findings.filter((f) => f.note === "imageSource");
    expect(sources.map((f) => [f.blockId, f.severity])).toEqual([["a", "advisory"], ["b", "advisory"]]);
    expect(rowsOf(sources)[0]).toMatchObject({ title: "Slika", detail: expect.stringContaining("provjerite imate li pravo na uporabu") });
    expect(splitIgnored(findings, ignore([], sources[0]!.key)).open.map((f) => f.note)).toEqual(["noCaption:image", "imageSource"]);
    expect(runChecks(model, [])).toEqual([]);
  });

  it("OC-343: a sourced picture with no stated right of use is listed with a jump to it", () => {
    const v5 = new Schema({ nodes: {
      doc: { content: "block+" }, text: { group: "inline" },
      image: { group: "block", atom: true, attrs: { nodeId: { default: null }, title: { default: "Potok" }, source: { default: null }, usageRight: { default: null } } },
    } });
    const doc = v5.node("doc", null, [
      v5.node("image", { nodeId: "a", source: "Arhiv" }), v5.node("image", { nodeId: "b", source: "Arhiv", usageRight: "licence" }), v5.node("image", { nodeId: "c" }),
    ]);
    const findings = runChecks(readReviewDoc(doc), ["str"]);
    const rights = findings.filter((f) => f.note === "imageRight");
    expect(rights.map((f) => [f.blockId, f.severity])).toEqual([["a", "advisory"]]);
    expect(rowsOf(rights)[0]).toMatchObject({ title: "Slika", detail: expect.stringContaining("Pravo uporabe") });
  });

  it("reads a line break as one and finds a place behind it", () => {
    const broken = new Schema({ nodes: {
      doc: { content: "paragraph+" }, paragraph: { content: "inline*", attrs: { nodeId: { default: null } } },
      text: { group: "inline" }, hardBreak: { group: "inline", inline: true, leafText: () => "\n" },
    } });
    const block = broken.node("paragraph", { nodeId: "p1" }, [
      broken.text("Prvi redak"), broken.node("hardBreak"), broken.text("drugi [izvor] ovdje."),
    ]);
    const model = readReviewDoc(broken.node("doc", null, [block]));
    expect(model.blocks[0]!.text).toBe("Prvi redak\ndrugi [izvor] ovdje.");
    const at = findingRange(block, 0, runChecks(model, ["hole"])[0]!)!;
    expect(block.textBetween(at.from - 1, at.to - 1)).toBe("[izvor]");
  });

  it("selects repeated findings independently after a native citation and rejects stale text", () => {
    const block = schema.node("paragraph", { nodeId: "p1" }, [
      schema.node("citation"), schema.text(" Uvijek [izvor] pa [izvor]."),
    ]);
    const doc = schema.node("doc", null, [block]);
    const hits = runChecks(readReviewDoc(doc), ["hole"]);
    expect(hits).toHaveLength(2);
    const first = findingRange(block, 0, hits[0]!)!;
    const second = findingRange(block, 0, hits[1]!)!;
    expect(doc.textBetween(first.from, first.to)).toBe("[izvor]");
    expect(doc.textBetween(second.from, second.to)).toBe("[izvor]");
    expect(second.from).toBeGreaterThan(first.to);
    const changed = schema.node("paragraph", { nodeId: "p1" }, [schema.text("Drugi tekst.")]);
    expect(findingRange(changed, 0, hits[1]!)).toBeNull();
    const advice = runChecks(readReviewDoc(doc), ["short"])[0]!;
    expect(findingRange(block, 0, { ...advice, excerpt: "[izvor]" })).toBeNull();
    expect(findingRange(block, 0, { ...advice, excerpt: "Uvijek" })).toEqual({ from: 3, to: 9 });
  });

  it("reads headings, text, citations and positions as the editor holds them", () => {
    const doc = schema.node("doc", null, [
      schema.node("heading", { level: 1, nodeId: "h1" }, [schema.text("Uvod")]),
      schema.node("paragraph", { nodeId: "p1" }, [schema.text("Prihod je 40% veći"), schema.node("citation"), schema.text(".")]),
      schema.node("heading", { level: 2, nodeId: "h2" }, [schema.text("Podaci")]),
    ]);
    const model = readReviewDoc(doc);
    expect(model.chapters.map((c) => [c.number, c.id, c.title])).toEqual([["1", "h1", "Uvod"], ["1.1", "h2", "Podaci"]]);
    expect(model.blocks.map((b) => [b.id, b.kind, b.citations, b.chapter])).toEqual([["h1", "heading", 0, 0], ["p1", "paragraph", 1, 0], ["h2", "heading", 0, 1]]);
    expect(model.blocks[1]!.pos).toBe(doc.child(0).nodeSize);
    expect(runChecks(model, ["num"])).toHaveLength(0);
  });
});

describe("WEB-LEKTA-SAVJETI: Lekta's advice stays in Pregled", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "block+" },
      text: { group: "inline" },
      heading: { group: "block", content: "inline*", attrs: { level: { default: 1 }, nodeId: { default: null } } },
      paragraph: { group: "block", content: "inline*", attrs: { nodeId: { default: null } } },
    },
  });
  const doc = schema.node("doc", null, [
    schema.node("heading", { level: 1, nodeId: "h1" }, [schema.text("Uvod")]),
    schema.node("paragraph", { nodeId: "p1" }, [schema.text("Razgovarali smo sa autorom. Konstrukcija ima 13 okvira od čelika i stup visine 2 m.")]),
    schema.node("paragraph", { nodeId: "p2" }, [schema.text("Kasnije je 16 okvira od čelika postavljeno na stup visine 2,5 m, a prihod je 40% veći. Više na https://primjer.hr/vrt u tekstu.")]),
  ]);
  const ADVICE = ["lang", "numcons", "cite"];

  it("does not prepare advice blocks for checks that do not use them", () => {
    const model = readReviewDoc(doc);
    let reads = 0;
    const observed = { ...model, blocks: model.blocks.map((block) => ({
      ...block, get level() { reads++; return block.level; },
    })) };
    for (const enabled of [null, [], ["hole"]]) {
      expect(runChecks(observed, enabled)).toEqual(runChecks(model, enabled));
    }
    expect(reads).toBe(0);
    runChecks(observed, ["cite"]);
    expect(reads).toBeGreaterThan(0);
  });

  it("Pregled's list finds all three kinds in this text", () => {
    const kinds = new Set(runChecks(readReviewDoc(doc), withAdvice(["num"])).map((f) => f.kind));
    for (const kind of ADVICE) expect(kinds.has(kind as never), kind).toBe(true);
  });

  it("Proba predaje does not show them, with the server's list or none", () => {
    for (const enabled of [null, ["num", "long"]]) {
      expect(readRehearsal(doc, enabled).advice.filter((f) => ADVICE.includes(f.kind))).toEqual([]);
    }
  });

  it("Brojke bez izvora keeps only its numbers", () => {
    const rows = numbersWithoutSource(readReviewDoc(doc), { kind: "work" });
    expect(rows.length).toBeGreaterThan(0);
    expect(runChecks(readReviewDoc(doc), ["num"]).every((f) => f.kind === "num")).toBe(true);
  });
});

describe("ED-POB-179: the findings list by effort", () => {
  const f = (id: string, kind: Finding["kind"], severity: Finding["severity"]) => ({ id, kind, severity }) as Finding;

  it("keeps required findings first, then the least work first, and the order of the text within equal work", () => {
    const list = [f("a", "claim", "advisory"), f("b", "long", "advisory"), f("c", "fix", "advisory"), f("d", "hole", "required"), f("e", "abbr", "advisory"), f("g", "num", "advisory")];
    expect(byEffort(list).map((x) => x.id)).toEqual(["d", "c", "e", "b", "a", "g"]);
    expect(list.map((x) => x.id)).toEqual(["a", "b", "c", "d", "e", "g"]);
  });
});
