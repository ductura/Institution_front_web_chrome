// LEKTA-PRAVOPIS-JS: provjera pravopisa u cistom JavaScriptu nad nepromijenjenim hr-dictom.
// Presude Hunspella u fixtureu su zamrznute jednom, izvan repoa (Hunspell samo kao crna kutija);
// vidi ductura/pravopis/README.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DictionaryFormatError, MAX_WORD_LENGTH, capitalize, capType, createSpellEngine, type Speller } from "../dict/spell/engine.ts";
import { parseAff } from "../dict/spell/aff.ts";
import { MAX_SUGGESTIONS, distance } from "../dict/spell/suggest.ts";

const DICT = join(import.meta.dirname, "..", "dict");
let hr: Speller | undefined;
const hrDict = () => (hr ??= createSpellEngine(readFileSync(join(DICT, "hr_HR.aff")), readFileSync(join(DICT, "hr_HR.dic"))));

/** Every form of every root, in dictionary order. */
function allForms(sp: Speller): string[] {
  const out = new Set<string>();
  for (const [root, list] of sp.roots) for (const flags of list) for (const f of sp.expand(root, flags)) out.add(f);
  return [...out];
}

/**
 * Dictionary forms the oracle rejects too: hr_HR.aff has "ICONV é e", so input "café-bar" becomes
 * "cafe-bar", which is not in the dictionary. Matching the oracle (criterion 1) wins here.
 */
const CAFE_BAR = ["", "a", "e", "u", "ove", "ovi", "om", "ska", "sku", "skom", "ske", "ova", "ovima", "ski", "skim", "skih", "skima", "sko", "skoj", "skog", "skoga", "skome", "skomu"]
  .map((s) => `café-bar${s}`);

/** Small seeded generator (fixed seed, so the sample is the same on every run). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const mini = (aff: string, dic: string) => createSpellEngine(aff, dic);
const BASE_AFF = ["SET UTF-8", "TRY aeiokt", "KEY qwe|asd"].join("\n");

describe("hr-dict: nijedna rijec iz rjecnika nije oznacena kao pogresna", () => {
  it("svih 1 048 868 oblika (53 644 korijena sa svim nastavcima i prefiksima) je tocno", () => {
    const sp = hrDict();
    const forms = allForms(sp);
    expect(sp.roots.size).toBe(53644);
    expect(forms.length).toBe(1048868);
    const wrong = forms.filter((f) => !sp.spell(f));
    expect(wrong.sort()).toEqual([...CAFE_BAR].sort());
  }, 180_000);

  it("uzorak od 60 000 oblika s fiksnim sjemenom tocan je i s velikim pocetnim slovom i velikim slovima", () => {
    const sp = hrDict();
    const forms = allForms(sp);
    const rnd = seeded(20261212);
    const wrong: string[] = [];
    let checked = 0;
    for (let i = 0; i < 60000; i++) {
      const f = forms[Math.floor(rnd() * forms.length)];
      for (const v of [f, capitalize(f), f.toUpperCase()]) {
        checked++;
        if (!sp.spell(v)) wrong.push(v);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(150000);
    // Allowed rejects, all rejected by the oracle as well: café-bar forms (ICONV), second entries of
    // the capitals-only root UNICEF in capitals (UNICEF-OVA), and re-cased mixed-case roots (mmHg, hl).
    const known = (w: string) => /^(café-bar|UNICEF-O)/iu.test(w) || ["MmHg", "Hl", "HL"].includes(w);
    expect(wrong.filter((w) => !known(w))).toEqual([]);
    expect(sp.spell("mmHg") && sp.spell("hl") && !sp.spell("MmHg") && !sp.spell("HL")).toBe(true);
  }, 180_000);
});

describe("hr-dict: presude se poklapaju s Hunspellom na zamrznutih 30 000 tokena", () => {
  it("0 razlika (izmjene slova, č/ć/đ/dž, ije/je, velika slova, BREAK, crtice, ICONV, brojevi)", () => {
    const sp = hrDict();
    const rows = readFileSync(join(import.meta.dirname, "pravopis", "hunspell-verdicts.tsv"), "utf8")
      .split("\n")
      .filter((l) => l && !l.startsWith("# "));
    expect(rows.length).toBe(30000);
    const diffs: string[] = [];
    for (const row of rows) {
      const tab = row.lastIndexOf("\t");
      const token = row.slice(0, tab);
      if (sp.spell(token) !== (row.slice(tab + 1) === "1")) diffs.push(token);
    }
    expect(diffs).toEqual([]);
  }, 120_000);

  it("ponasanje utvrdjeno usporedbom: razmaci, tocke, crtice, naglasci, velika slova", () => {
    const sp = hrDict();
    const cases: [string, boolean][] = [
      ["kuća", true], ["Kuća", true], ["KUĆA", true], ["kUĆA", false], ["kuca", true],
      ["  kuća", true], ["kuća ", false], ["  ", true], ["", true], ["...", true],
      ["kuća.", true], ["kuća...", true], ["kućá", true], ["kuc\u0301a", true], ["kuc\u030Ca", false],
      ["-kuća", true], ["kuća-", true], ["'kuća'", true], ["kuća.kuća", true], ["- ", true], [".-", true],
      ["-.", false], ["'.", false], ["KUĆA-", true], ["ZAGREB-", true], ["AIDS-", false], ["HDSSB-", false],
      ["Zagreb", true], ["zagreb", false], ["ZAGREB", true], ["AIDS", true], ["Aids", false], ["aids", false],
      ["UNICEF-ova", true], ["UNICEF-A", true], ["UNICEF-OVA", false], ["HDZ-OVA", true],
      ["123", true], ["1.000,5", true], ["12-13", true], ["1a", false],
    ];
    expect(cases.filter(([w, want]) => sp.spell(w) !== want).map(([w]) => w)).toEqual([]);
  });
});

describe("prijedlozi", () => {
  it("nude ispravak za tipicne pogreske, s ocuvanim velikim slovima", () => {
    const sp = hrDict();
    expect(sp.suggest("rjecnk")[0]).toBe("rječnik");
    expect(sp.suggest("znnost")[0]).toBe("znanost");
    // Two letters swapped across a gap (one slip, not two substitutions).
    expect(sp.suggest("lorom").slice(0, 5)).toContain("rolom");
    expect(sp.suggest("godama").slice(0, 5)).toContain("dogama");
    expect(sp.suggest("zagreb")[0]).toBe("Zagreb");
    expect(sp.suggest("kućA")[0]).toBe("kuća");
    expect(sp.suggest("KUĆAA")).toContain("KUĆA");
    expect(sp.suggest("Kućaa")[0]).toBe("Kuća");
    expect(sp.suggest("PEČENJARIuMA")[0]).toBe("Pečenjari Uma");
    expect(sp.suggest("kućaa")).toContain("kuća a");
    expect(sp.suggest("kuća")).not.toContain("kuća");
    // KEEPCASE roots come back as written when re-casing would give the input or a rejected word.
    expect(sp.suggest("KG")).toContain("kg");
    expect(sp.suggest("Kg")).toContain("kg");
    expect(sp.suggest("DB")).toContain("dB");
    // A correct word in capitals is never offered in lower case.
    expect(sp.suggest("KUĆA")).not.toContain("kuća");
    expect(sp.suggest("Kuća")).not.toContain("kuća");
    // ICONV folds é to e, so the root café-bar can never pass spell() and is not offered.
    expect(sp.suggest("cafe-bar")).not.toContain("café-bar");
    expect(sp.suggest("").length).toBe(0);
  });

  it("svaki prijedlog je tocna rijec ili par tocnih rijeci, najvise 15", () => {
    const sp = hrDict();
    for (const w of ["kućaa", "UNICEF-OVA", "kRASTURITI", "TeUPE", "rjecnk", "aids", "Aids", "HGS-ja", "ijestu", "lorom", "cafe-bar", "KG", "Kg", "DB"]) {
      const out = sp.suggest(w);
      expect(out.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
      for (const s of out) expect(s.split(" ").every((p) => sp.spell(p)), `${w} -> ${s}`).toBe(true);
    }
  });

  it("prvi prijedlog Hunspella je medju nasih prvih 5 za barem 99 % zamrznutih tokena s jednom izmjenom", () => {
    const sp = hrDict();
    const rows = readFileSync(join(import.meta.dirname, "pravopis", "hunspell-suggestions.tsv"), "utf8")
      .split("\n")
      .filter((l) => l && !l.startsWith("# "))
      .map((l) => l.split("\t") as [string, string]);
    expect(rows.length).toBe(200);
    const miss = rows.filter(([token, first]) => !sp.suggest(token).slice(0, 5).includes(first));
    expect(miss.length, miss.map(([token, first]) => `${token} -> ${first}`).join(", ")).toBeLessThanOrEqual(2);
  }, 120_000);

  it("rijec s NOSUGGEST nikad nije predlozena", () => {
    const sp = hrDict();
    const nosug = sp.aff.nosuggest!;
    const banned = new Set<string>();
    for (const [root, list] of sp.roots) for (const f of list) if (f.has(nosug)) for (const x of sp.expand(root, f)) banned.add(x);
    expect(banned.size).toBeGreaterThan(0);
    const rnd = seeded(5);
    const pool = [...banned];
    for (let i = 0; i < 40; i++) {
      const w = pool[Math.floor(rnd() * pool.length)];
      const typo = w.length > 2 ? w.slice(0, 1) + w.slice(2) : `${w}a`;
      for (const s of [...sp.suggest(typo), ...sp.suggest(`${w}x`)]) {
        for (const part of s.split(" ")) expect(banned.has(part), `${typo} -> ${s}`).toBe(false);
      }
    }
  }, 60_000);
});

describe("otpornost: nikad iznimka, nikad zastoj", () => {
  it("nasumicni Unicode, emoji, NFC/NFD, dugi nizovi i ne-nizovi", async () => {
    const sp = hrDict();
    const odd: unknown[] = [undefined, null, 42, {}, "\u0000", "\uD800", "🙂".repeat(80), "a".repeat(10_000), "-".repeat(500), ". ".repeat(300)];
    for (const w of odd) {
      expect(typeof sp.spell(w as string)).toBe("boolean");
      expect(Array.isArray(sp.suggest(w as string))).toBe(true);
    }
    expect(sp.spell("a".repeat(MAX_WORD_LENGTH + 1))).toBe(false);
    await fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 40 }), (w) => {
        const t = performance.now();
        const ok = typeof sp.spell(w) === "boolean" && typeof sp.spell(w.normalize("NFD")) === "boolean";
        return ok && performance.now() - t < 200;
      }),
      { numRuns: 3000, seed: 42 },
    );
    await fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 30 }), (w) => {
        const t = performance.now();
        const out = sp.suggest(w);
        return Array.isArray(out) && out.length <= MAX_SUGGESTIONS && performance.now() - t < 3000;
      }),
      { numRuns: 150, seed: 42 },
    );
  }, 120_000);

  it("pogresan .aff ili .dic baca DictionaryFormatError", () => {
    const bad: [string, string][] = [
      ["SET ISO8859-2", ""],
      ["SET", ""],
      ["FLAG weird", ""],
      ["NOSUCH 1", ""],
      ["SFX A Y 1\nSFX A 0 a [ab", "x/A"],
      ["SFX A Y 2\nSFX A 0 a .", ""],
      ["SFX A Y 1\nSFX A 0 a .\nSFX A 0 b .", ""],
      ["SFX A X 1", ""],
      ["SFX A Y n", ""],
      ["SFX A Y 1\nSFX A 0 a/B .", ""],
      ["SFX A Y 1\nSFX A 0", ""],
      ["REP x", ""],
      ["REP 1\nREP a", ""],
      ["FLAG long\nAF 1\nAF AAB", ""],
      ["FLAG long\nSFX AA Y 1\nSFX AA 0 a .", "x/AAA"],
      ["AF 1\nAF A", "x/2"],
    ];
    for (const [aff, dic] of bad) expect(() => mini(aff, dic), aff).toThrow(DictionaryFormatError);
  });

  it("deklarirane, a neimplementirane oznake: dopustene u .aff, zabranjene na rijeci", () => {
    for (const d of ["NEEDAFFIX", "FORBIDDENWORD", "COMPOUNDFLAG", "ONLYINCOMPOUND", "CIRCUMFIX"]) {
      expect(() => mini(`${d} X`, "1\nkuća/A")).not.toThrow();
      expect(() => mini(`${d} X`, "1\nkuća/X"), d).toThrow(/not supported/u);
    }
    expect(() => mini("COMPOUNDMIN 3", "")).toThrow(/unsupported directive/u);
    expect(() => mini("NEEDAFFIX", "")).toThrow(/needs 1 fields/u);
  });
});

describe("citac formata na malim rjecnicima", () => {
  it("nastavci, prefiksi, uvjeti, unakrsni proizvod, FULLSTRIP i oznake po nacinu", () => {
    const aff = [
      BASE_AFF,
      "# comment",
      "PFX P Y 1",
      "PFX P 0 ne .",
      "PFX Q N 1",
      "PFX Q k 0 k",
      "SFX S Y 3",
      "SFX S 0 a [^aeiou]  # trailing comment",
      "SFX S o i o",
      "SFX S 0 e [xy]",
      "SFX N N 1",
      "SFX N 0 ov .",
      "SFX F Y 1",
      "SFX F ab 0 ab",
    ].join("\n");
    const sp = mini(aff, "3\nstol/SP\nkino/SP\nkrov/QN\nab/F");
    expect(["stol", "stola", "nestol", "nestola", "kino", "kini", "nekini", "rov", "krovov"].filter((w) => !sp.spell(w))).toEqual([]);
    expect(["stole", "kinoa", "nekrov", "rovov", "nekinoa"].filter((w) => sp.spell(w))).toEqual([]);
    expect(sp.spell("")).toBe(true);
    // Without FULLSTRIP a rule may not remove the whole word.
    expect(sp.expand("ab", sp.roots.get("ab")![0])).toEqual(["ab"]);
    const full = mini(`FULLSTRIP\n${aff}`, "ab/F\nkrov/Q");
    expect(full.expand("ab", full.roots.get("ab")![0])).toEqual(["ab", ""]);
    expect(full.spell("rov")).toBe(true);

    const long = mini("FLAG long\nSFX Aa Y 1\nSFX Aa 0 a .\nAF 1\nAF AaBb", "x/1\ny/Aa");
    expect([long.spell("xa"), long.spell("ya"), long.spell("za")]).toEqual([true, true, false]);
    const num = mini("FLAG num\nSFX 12 Y 1\nSFX 12 0 a .", "x/3,12");
    expect(num.spell("xa")).toBe(true);
    const utf = mini("FLAG UTF-8\nSFX ž Y 1\nSFX ž 0 a .", "x/ž\ny/");
    expect([utf.spell("xa"), utf.spell("y")]).toEqual([true, true]);
    expect(parseAff("﻿SET UTF-8\r\nTRY ab").tryChars).toBe("ab");
  });

  it("KEEPCASE, NOSUGGEST, ICONV, BREAK i dodane rijeci", () => {
    const aff = [BASE_AFF, "KEEPCASE K", "NOSUGGEST X", "ICONV 1", "ICONV ’ '", "BREAK 3", "BREAK ^-", "BREAK -$", "BREAK -"].join("\n");
    const sp = mini(aff, "kHz/K\nmama\nsranje/X\nd'Ivo\nNATO\nNATO/K\nIvo");
    expect(["kHz", "mama", "Mama", "MAMA", "d’Ivo", "mama-mama", "-mama", "mama-", "NATO", "Ivo", "IVO"].filter((w) => !sp.spell(w))).toEqual([]);
    expect(["KHZ", "Khz", "khz", "mAma", "nato", "Nato", "ivo"].filter((w) => sp.spell(w))).toEqual([]);
    expect(sp.suggest("sranj")).not.toContain("sranje");
    expect(sp.suggest("KHz")).not.toContain("KHZ");
    sp.addWord("Ductura");
    sp.addWord("Ductura");
    sp.addWord("");
    sp.addWord("NATO");
    expect([sp.spell("Ductura"), sp.spell("DUCTURA"), sp.spell("ductura")]).toEqual([true, true, false]);
    expect(sp.suggest("Dutcura")).toContain("Ductura");
  });

  it("prijedlozi na malom rjecniku: REP, KEY, TRY, rastavljanje i velika slova", () => {
    const aff = [BASE_AFF, "REP 3", "REP ^x ks", "REP z$ s", "REP f_f ff", "SFX S Y 1", "SFX S 0 a ."].join("\n");
    const sp = mini(aff, "kas/S\nkaos\nff\ntok\nsto\nstok\nwe\nZadar/S");
    expect(sp.suggest("xas")).toContain("kas");
    expect(sp.suggest("kaz")).toContain("kas");
    expect(sp.suggest("f f")).toContain("ff");
    expect(sp.suggest("kaso")).toContain("kaos");
    expect(sp.suggest("stotok")).toContain("sto tok");
    expect(sp.suggest("qe")).toContain("we");
    expect(sp.suggest("STOKK")).toContain("STOK");
    expect(sp.suggest("zadara")[0]).toBe("Zadara");
    expect(sp.suggest("ZADRA")).toContain("ZADAR");
    expect(sp.suggest("StoTok")).toContain("Sto Tok");
  });

  it("pomocne funkcije", () => {
    expect([capType("123"), capType("abc"), capType("Abc"), capType("ABC"), capType("AbC"), capType("aBc")])
      .toEqual(["none", "lower", "init", "all", "mixedInit", "mixed"]);
    expect(distance("kuća", "kuća")).toBe(0);
    expect(distance("kuca", "kuća")).toBeLessThan(distance("kuxa", "kuća"));
    expect(distance("kuća", "kuać")).toBeLessThan(2);
    expect(distance("", "abc")).toBe(3);
    expect(distance("qa", "wa", ["qwe"])).toBeLessThan(distance("qa", "pa", ["qwe"]));
    // Letters past the flat table (U+0180 and up) use the fallback map: neighbours 0.8, others 1.
    expect(distance("aǅ", "aǆ", ["ǅǆ"])).toBe(0.8);
    expect(distance("aǅ", "ač", ["ǅǆ"])).toBe(1);
    // With a bound: the length gap alone, or a whole row above it, gives up early.
    expect(distance("a", "abcd", [], 2)).toBe(Infinity);
    expect(distance("abcd", "wxyz", [], 1.5)).toBe(Infinity);
    expect(distance("kuca", "kuća", [], 1)).toBe(0.4);
  });

  it("distance s granicom: tocna vrijednost do granice, iznad nje samo vise od granice", async () => {
    const letter = fc.constantFrom("a", "b", "c", "č", "ć", "q", "w", "ǅ", "ǆ");
    const word = fc.array(letter, { maxLength: 9 }).map((l) => l.join(""));
    await fc.assert(
      fc.property(word, word, fc.constantFrom(0, 0.4, 1, 1.5, 3), (a, b, bound) => {
        const exact = distance(a, b, ["qwe", "ǅǆ"]);
        const bounded = distance(a, b, ["qwe", "ǅǆ"], bound);
        if (exact <= bound) expect(bounded).toBe(exact);
        else expect(bounded).toBeGreaterThan(bound);
      }),
      { numRuns: 3000, seed: 4242 },
    );
  });
});
