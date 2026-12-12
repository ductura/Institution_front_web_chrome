import { describe, expect, it } from "vitest";

import { MAX_SOURCES, paragraphsFromText, problemOf, runCheck, toView, type Door, type SourceCrossCheckResult } from "./model";

// WEB-LEKTA-IZVORI: invented text only. The real comparison runs through Lekta (izvori.dom.test.ts, ductura/izvori.test.ts).
const file = (name: string, text = "x") => new File([text], name);
const SHARED = "izmišljena rečenica o mjerenju protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrošnje";

describe("problemOf", () => {
  it("asks for the work, then for a source, and lets a pasted work with one source through", () => {
    expect(problemOf({ file: null, text: "  \n" }, [file("a.txt")])).toEqual({ kind: "noWork" });
    expect(problemOf({ file: null, text: "Rad." }, [])).toEqual({ kind: "noSources" });
    expect(problemOf({ file: null, text: "Rad." }, [file("a.txt")])).toBeNull();
    expect(problemOf({ file: file("rad.DOCX"), text: "" }, [file("a.md")])).toBeNull();
  });
  it("refuses more sources than the limit, a type Lekta does not read and a file over the size limit, by name", () => {
    expect(problemOf({ file: null, text: "Rad." }, Array.from({ length: MAX_SOURCES + 1 }, (_, i) => file(`${i}.txt`)))).toEqual({ kind: "tooMany" });
    expect(problemOf({ file: file("rad.pdf"), text: "" }, [file("a.txt")])).toEqual({ kind: "unsupported", fileName: "rad.pdf" });
    expect(problemOf({ file: null, text: "Rad." }, [file("a.txt"), file("b.odt")])).toEqual({ kind: "unsupported", fileName: "b.odt" });
    const big = file("velika.txt");
    Object.defineProperty(big, "size", { value: 21 * 1024 * 1024 });
    expect(problemOf({ file: null, text: "Rad." }, [big])).toEqual({ kind: "tooBig", fileName: "velika.txt" });
  });
});

describe("paragraphsFromText", () => {
  it("numbers the non-empty lines from 1 and ignores CR", () => {
    expect(paragraphsFromText("Prvi.\r\n\r\n  Drugi.  \nTreći.")).toEqual([{ index: 1, text: "Prvi." }, { index: 2, text: "Drugi." }, { index: 3, text: "Treći." }]);
  });
});

const RESULT: SourceCrossCheckResult = {
  version: 1,
  sourceFiles: [{ fileName: "izvjestaj.md", paragraphCount: 2 }],
  overlap: {
    version: 1, paragraphsScanned: 3, sourceFilesUsed: 1, flaggedCount: 1,
    findings: [
      { paragraphIndex: 2, excerpt: "izmišljena rečenica", looksMarked: false, bestMatch: { sourceFileName: "izvjestaj.md", overlapCount: 9, sampleNgram: "a b c" }, flagged: true },
      { paragraphIndex: 4, excerpt: "„navod” (Horvat, 2020)", looksMarked: true, bestMatch: { sourceFileName: "izvjestaj.md", overlapCount: 3, sampleNgram: "d e f" }, flagged: false },
    ],
  },
  claims: [
    { claim: { kind: "number-unit", raw: "42 kW", paragraphIndex: 3 }, foundInAnySource: true, perSource: [{ fileName: "izvjestaj.md", found: true, context: "Snaga iznosi 42 kW." }] },
    { claim: { kind: "number-unit", raw: "310 mm", paragraphIndex: 3 }, foundInAnySource: false, perSource: [{ fileName: "izvjestaj.md", found: false, context: null }] },
  ],
  summary: { paragraphsFlagged: 1, claimsChecked: 2, claimsFound: 1, claimsNotFound: 1, text: "" },
};

describe("toView", () => {
  it("shows only the paragraphs without a visible quotation, counts the quoted ones and splits the claims", () => {
    const view = toView(RESULT);
    expect(view.overlap).toEqual([{ paragraph: 2, excerpt: "izmišljena rečenica", fileName: "izvjestaj.md", count: 9, sample: "a b c" }]);
    expect(view.marked).toBe(1);
    expect(view.missing).toEqual([{ paragraph: 3, claim: "310 mm", kind: "number-unit" }]);
    expect(view.found).toEqual([{ paragraph: 3, claim: "42 kW", kind: "number-unit", places: [{ fileName: "izvjestaj.md", context: "Snaga iznosi 42 kW." }] }]);
    expect([view.sources, view.scanned, view.claimsChecked, view.missingTotal]).toEqual([["izvjestaj.md"], 3, 2, 1]);
  });
  it("shows the first 50 missing claims and keeps the total", () => {
    const claims = Array.from({ length: 60 }, (_, i) => ({ claim: { kind: "bare-number" as const, raw: String(100 + i), paragraphIndex: 1 }, foundInAnySource: false, perSource: [] }));
    const view = toView({ ...RESULT, claims });
    expect([view.missing.length, view.missingTotal]).toEqual([50, 60]);
  });
});

describe("runCheck", () => {
  const door = (over: Partial<Door>): Door => ({ paragraphsOf: async () => [], analyze: async () => RESULT, cancel: () => false, ...over });
  it("compares pasted text without reading a file and passes Lekta the numbered paragraphs", async () => {
    let given: unknown = null;
    const outcome = await runCheck({ file: null, text: `Uvod.\n${SHARED}` }, [file("a.txt")], door({
      paragraphsOf: async () => { throw new Error("not read"); },
      analyze: async (paragraphs) => { given = paragraphs; return RESULT; },
    }));
    expect(outcome?.status).toBe("done");
    expect(given).toEqual([{ index: 1, text: "Uvod." }, { index: 2, text: SHARED }]);
  });
  it("does not start Lekta on the sources when the run was stopped while the work was being read", async () => {
    let analyzed = 0;
    let live = true;
    const outcome = await runCheck({ file: file("rad.txt"), text: "" }, [file("a.txt")], door({
      paragraphsOf: async () => { live = false; return [{ index: 1, text: SHARED }]; },
      analyze: async () => { analyzed += 1; return RESULT; },
    }), () => live);
    expect([outcome, analyzed]).toEqual([null, 0]);
  });
  it("says the work is empty, a type is unreadable, Lekta's time ran out or the files could not be read", async () => {
    expect(await runCheck({ file: file("rad.txt"), text: "" }, [file("a.txt")], door({}))).toEqual({ status: "empty" });
    const unsupported = Object.assign(new Error("Nepodržan format"), { name: "UnsupportedSourceMaterialError" });
    expect(await runCheck({ file: null, text: "Rad." }, [file("a.txt")], door({ analyze: async () => { throw unsupported; } }))).toEqual({ status: "unsupported" });
    const late = new Error("Provjera s izvorima je trajala predugo i prekinuta je.");
    expect(await runCheck({ file: null, text: "Rad." }, [file("a.txt")], door({ analyze: async () => { throw late; } }))).toEqual({ status: "tooLong" });
    expect(await runCheck({ file: file("rad.docx"), text: "" }, [file("a.txt")], door({ paragraphsOf: async () => { throw new Error("zip"); } }))).toEqual({ status: "failed" });
  });
});
