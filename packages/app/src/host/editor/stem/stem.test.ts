import { describe, expect, it } from "vitest";

import type { CanonicalDocumentV4, NodeId } from "../../../../../editor-core/src/document/document/index.ts";

import { buildTex, texEscape, type TexCitations } from "./latex";
import { stemHr } from "./messages.hr";
import { checkQuote, findQuotes, locatorPage } from "./quote-check";
import { dismissKey, reviewQuotes } from "./quote-review";

// WEB-2134 (par-e-stem): invented work, invented source, invented proof text.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as NodeId;
const t = (text: string) => ({ type: "text" as const, text, marks: [] });
const QUOTE = "Svaka pojava ima svoj uzrok u prethodnoj pojavi";
const doc: CanonicalDocumentV4 = {
  schemaVersion: 4,
  sources: [{ id: "s1" as never, type: "book", authors: [{ kind: "person", family: "Ilić", given: "Ana" }], year: 2001, title: "Uvod u ogledno", place: "Zagreb", publisher: "Ogledna naklada" }],
  nodes: [
    { type: "heading", id: id(1), level: 1, children: [t("Uvod & svrha")] },
    { type: "paragraph", id: id(2), children: [t(`Autorica piše: „${QUOTE}” `), { type: "citation", sourceId: "s1" as never, locator: "12" }, t(". Vidi "), { type: "crossReference", targetId: id(4) }, t(" i "), { type: "inlineFormula", tex: "x^2" }, t(" 50% _ ")] },
    { type: "paragraph", id: id(3), children: [t("Kratko „premalo” "), { type: "citation", sourceId: "s1" as never }] },
    { type: "formula", id: id(4), tex: "\\frac{a}{b}" },
    { type: "bulletItem", id: id(5), children: [t("prva")] },
    { type: "bulletItem", id: id(6), children: [t("druga")] },
    { type: "codeBlock", id: id(7), language: "python", caption: "Zbroj", children: [t("print(1 + 1)")] },
    { type: "box", id: id(8), kind: "theorem", children: [{ type: "paragraph", id: id(9), children: [t("Tvrdnja.")] }] },
  ],
};

describe("findQuotes", () => {
  it("takes only long quotes followed by a citation", () => {
    expect(findQuotes(doc)).toEqual([{ blockId: id(2), quote: QUOTE, sourceId: "s1", locator: "12" }]);
  });
  it("ignores a citation that is too far away", () => {
    const far: CanonicalDocumentV4 = { ...doc, nodes: [{ type: "paragraph", id: id(2), children: [t(`„${QUOTE}” ${"x".repeat(70)}`), { type: "citation", sourceId: "s1" as never }] }] };
    expect(findQuotes(far)).toEqual([]);
  });
});

describe("checkQuote", () => {
  const found = findQuotes(doc)[0]!;
  it("gives no verdict without a proof or note", () => {
    expect(checkQuote(found, undefined)).toEqual({ kind: "none" });
    expect(checkQuote(found, { proofs: [], notes: [] })).toEqual({ kind: "none" });
    expect(checkQuote(found, { proofs: [], notes: [{ text: "prekratko" }] })).toEqual({ kind: "none" });
  });
  it("confirms a quote that is in the proof, on the quoted page", () => {
    const v = checkQuote(found, { proofs: [{ page: "12", text: `Neki tekst. ${QUOTE}, kaže se dalje u knjizi.` }], notes: [] });
    expect(v).toMatchObject({ kind: "ok", message: stemHr.quote.matchesProof("12") });
  });
  it("names the other page when the proof has the text elsewhere", () => {
    const v = checkQuote(found, { proofs: [{ page: "14", text: `Neki tekst. ${QUOTE}, kaže se dalje u knjizi.` }], notes: [] });
    expect(v).toMatchObject({ kind: "page", message: stemHr.quote.pageDiffers("14", "12") });
  });
  it("confirms from a note longer than 20 characters", () => {
    expect(checkQuote(found, { proofs: [], notes: [{ text: `Bilješka: ${QUOTE} i još malo teksta.` }] })).toMatchObject({ kind: "ok", message: stemHr.quote.matchesNote });
  });
  it("says in milder words that the wording differs, never that it disagrees", () => {
    const v = checkQuote(found, { proofs: [{ page: "12", text: "Svaka pojava ima svoj razlog u prethodnoj pojavi kaže autor ovdje jasno" }], notes: [] });
    expect(v.kind).toBe("differs");
    if (v.kind === "differs") {
      expect(v.message).toContain("razlikuje se od teksta u priloženoj potvrdi");
      expect(v.message).toContain("uzrok");
      expect(v.message).not.toMatch(/ne slaže/i);
    }
  });
  it("says where it was not found", () => {
    const v = checkQuote(found, { proofs: [{ page: "3", text: "Potpuno drugi tekst o sasvim drugoj temi, bez ikakvog dodira s navodom." }], notes: [] });
    expect(v).toMatchObject({ kind: "missing" });
    expect(v.kind === "missing" && v.message).toContain("nije pronađen u priloženoj potvrdi");
  });
  it("reads the page number of a locator", () => {
    expect(locatorPage("str. 12–13")).toBe("12");
    expect(locatorPage(null)).toBeNull();
  });
});

describe("reviewQuotes", () => {
  const found = findQuotes(doc)[0]!;
  it("is empty without quotes", () => {
    expect(reviewQuotes({ ...doc, nodes: [] }, {}).summary).toBe(stemHr.review.empty);
  });
  it("says nothing could be compared when nothing is attached", () => {
    const r = reviewQuotes(doc, {});
    expect(r.summary).toBe(stemHr.review.unchecked);
    expect(r.checked).toBe(0);
  });
  it("counts N when all are confirmed and N of M otherwise; a dismissed mismatch is not open", () => {
    const ok = { s1: { proofs: [{ page: "12", text: QUOTE + " dalje u tekstu" }], notes: [] } };
    expect(reviewQuotes(doc, ok).summary).toBe("Potvrđeno: 1");
    const bad = { s1: { proofs: [{ page: "3", text: "Potpuno drugi tekst o sasvim drugoj temi, bez ikakvog dodira s navodom." }], notes: [] } };
    const r = reviewQuotes(doc, bad);
    expect(r.summary).toBe("0 od 1 potvrđeno");
    expect(r.open).toHaveLength(1);
    expect(reviewQuotes(doc, bad, new Set([dismissKey(found)])).open).toHaveLength(0);
  });
});

describe("buildTex", () => {
  // A stand-in for the institution's style; the real one is the shell's.
  const citations: TexCitations = {
    inText: (s, locator) => `(${s.authors[0]?.kind === "person" ? s.authors[0].family : "?"}, ${s.year}${locator ? `: ${locator}` : ""})`,
    entry: (s) => `${s.title} (${s.year})`,
    order: (list) => [...list].sort((a, b) => a.title.localeCompare(b.title, "hr")),
  };
  const tex = buildTex(doc, { title: "Ogledni rad", citations });
  it("escapes special characters and labels the headings", () => {
    expect(texEscape("a_b & 50% #1")).toBe("a\\_b \\& 50\\% \\#1");
    expect(texEscape("ras\u00adtava i pdf\u2011a")).toBe("ras\\-tava i pdf\\mbox{-}a");
    expect(tex).toContain("\\section{Uvod \\& svrha}\\label{sec:" + id(1) + "}");
    expect(tex).toContain("50\\% \\_");
  });
  it("turns formulas, code, boxes, references and lists into LaTeX", () => {
    expect(tex).toContain("\\begin{equation}\\label{eq:" + id(4) + "}\n\\frac{a}{b}\n\\end{equation}");
    expect(tex).toContain("$x^2$");
    expect(tex).toContain("\\ref{eq:" + id(4) + "}");
    expect(tex).toContain("\\begin{lstlisting}[label={lst:" + id(7) + "},caption={Zbroj},language=Python]\nprint(1 + 1)\n\\end{lstlisting}");
    expect(tex).toContain("\\begin{teorem}\\label{box:" + id(8) + "}\nTvrdnja.\n\\end{teorem}");
    expect(tex).toContain("\\begin{itemize}\n\\item prva\n\\item druga\n\\end{itemize}");
  });

  it("says which items of a checklist are ticked, and leaves other lists as they were (ED-POB-120)", () => {
    const out = buildTex({ ...doc, nodes: [
      { type: "bulletItem", id: id(41), checked: true, children: [t("[a] prva")] },
      { type: "bulletItem", id: id(42), checked: false, children: [t("druga")] },
      { type: "bulletItem", id: id(43), children: [t("treća")] },
    ] }, { title: "", citations });
    expect(out).toContain("\\begin{itemize}\n\\item[$\\boxtimes$] [a] prva\n\\item[$\\square$] druga\n\\item treća\n\\end{itemize}");
    expect(out).toMatch(/\\usepackage\{[^}]*amssymb/);
  });
  it("KOD-JEZICI-WEB: writes C++, MATLAB, Verilog and VHDL with the listings language names", () => {
    const code = (language: "cpp" | "matlab" | "verilog" | "vhdl", n: number, text: string) =>
      ({ type: "codeBlock" as const, id: id(n), language, children: [t(text)] });
    const out = buildTex({ ...doc, nodes: [code("cpp", 11, "int x;"), code("matlab", 12, "y = x.^2;"), code("verilog", 13, "module m; endmodule"), code("vhdl", 14, "entity e is end;")] }, { title: "", citations });
    expect(out).toContain("\\begin{lstlisting}[label={lst:" + id(11) + "},language=C++]\nint x;\n\\end{lstlisting}");
    expect(out).toContain("[label={lst:" + id(12) + "},language=Matlab]\ny = x.^2;\n");
    expect(out).toContain("[label={lst:" + id(13) + "},language=Verilog]\nmodule m; endmodule\n");
    expect(out).toContain("[label={lst:" + id(14) + "},language=VHDL]\nentity e is end;\n");
    // A block without a language has no language key.
    const none = buildTex({ ...doc, nodes: [{ type: "codeBlock", id: id(15), children: [t("x")] }] }, { title: "", citations });
    expect(none).toContain("\\begin{lstlisting}[label={lst:" + id(15) + "}]\nx\n\\end{lstlisting}");
  });
  it("KOD-JEZICI-WEB: keeps the edge characters of code as they are and never ends a listing early", () => {
    const edge = "a = { } \\ ~ % $ # _ ^ & and";
    const out = buildTex({ ...doc, nodes: [{ type: "codeBlock", id: id(16), language: "matlab", children: [t(edge)] }] }, { title: "", citations });
    expect(out).toContain(`]\n${edge}\n\\end{lstlisting}`);
    expect(out).not.toContain("escapechar");
    // Code that holds the end of a listing writes that backslash through an escape character the code does not use.
    const tricky = "% \\end{lstlisting} `x`\ndisp(1)";
    const at = buildTex({ ...doc, nodes: [{ type: "codeBlock", id: id(17), children: [t(tricky)] }] }, { title: "", citations });
    expect(at).toContain(",escapechar=@]\n% @\\textbackslash{}@end{lstlisting} `x`\ndisp(1)\n\\end{lstlisting}");
    expect(at.split("\\end{lstlisting}").length - 1).toBe(1);
  });
  it("KOD-JEZICI-WEB: writes Croatian letters of a listing as accents, only for a work that has them", () => {
    expect(tex).not.toContain("literate=");
    const out = buildTex({ ...doc, nodes: [{ type: "codeBlock", id: id(18), language: "cpp", children: [t("int x; // čćšžđ ČĆŠŽĐ")] }] }, { title: "", citations });
    expect(out).toContain("literate={č}{{\\v{c}}}1 {ć}{{\\'c}}1 {š}{{\\v{s}}}1 {ž}{{\\v{z}}}1 {đ}{{\\dj}}1");
    expect(out.indexOf("literate=")).toBeLessThan(out.indexOf("\\begin{document}"));
    expect(out).toContain("int x; // čćšžđ ČĆŠŽĐ");
  });
  it("cites from the institution's style and lists the cited source", () => {
    expect(tex).toContain("\\navod{ilic2001}{(Ilić, 2001: 12)}");
    expect(tex).toContain("\\DeclareRobustCommand{\\navod}");
    expect(tex).toMatch(/\\renewcommand\{\\refname\}\{Literatura\}\n\\begin\{thebibliography\}\{99\}\n\\bibitem\{ilic2001\} Uvod u ogledno/);
  });
  it("ED-POB-33: a numbered style cites with \\cite and leaves the numbering to LaTeX", () => {
    const seen: string[] = [];
    const numberOf = (sourceId: string) => (seen.includes(sourceId) ? seen.indexOf(sourceId) : seen.push(sourceId) - 1) + 1;
    const numeric: TexCitations = {
      inText: (s, locator) => `[${numberOf(s.id)}${locator ? `, ${locator}` : ""}]`,
      entry: (s) => `[${numberOf(s.id)}] ${s.title}`,
      order: (list) => [...list].sort((a, b) => numberOf(a.id) - numberOf(b.id)),
    };
    const out = buildTex(doc, { title: "", citations: numeric });
    expect(out).toContain("\\cite[{12}]{ilic2001}");
    expect(out).toContain("\\bibitem{ilic2001} Uvod u ogledno");
    expect(out).not.toContain("\\navod");
    expect(out).not.toContain("@biblabel");
  });
  it("is the same bytes for the same work, and a reference to nothing is marked", () => {
    expect(buildTex(doc, { title: "Ogledni rad", citations })).toBe(tex);
    const lost: CanonicalDocumentV4 = { ...doc, nodes: [{ type: "paragraph", id: id(2), children: [{ type: "crossReference", targetId: id(99) }] }] };
    expect(buildTex(lost, { title: "", citations })).toContain("[referenca?]");
  });
  it("ED-128: loads mhchem only for a work with a chemistry formula", () => {
    expect(tex).not.toContain("mhchem");
    const chem: CanonicalDocumentV4 = { ...doc, nodes: [{ type: "paragraph", id: id(2), children: [t("Kiselina "), { type: "inlineFormula", tex: "\\ce{H2SO4}" }] }] };
    const out = buildTex(chem, { title: "", citations });
    expect(out).toContain("\\usepackage[version=4]{mhchem}");
    expect(out).toContain("$\\ce{H2SO4}$");
    expect(out.indexOf("mhchem")).toBeLessThan(out.indexOf("\\begin{document}"));
  });

  it("honours v5 column alignment and aligns decimal marks without rounding or replacing separators", () => {
    const tex = buildTex({ schemaVersion: 5, sources: [], nodes: [{
      type: "table", id: id(12), header: true, stripes: false, landscape: false,
      columnAligns: ["center", "left", "right", "right"],
      rows: [["Ime", "", "Masa", "Oznaka"], ["A", "B", "12,3", "7,5"], ["C", "D", "-2.00", "2"], ["E", "F", "4", "x"]],
      merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }],
    }] }, { title: "T", citations });
    expect(tex).toContain("\\begin{tabular}{|c|l|r|r|}");
    expect(tex).toContain("\\multicolumn{2}{|c|}{\\textbf{Ime}}");
    expect(tex).toContain("12,3\\phantom{0} & 7,5");
    expect(tex).toContain("-2.00 & 2 \\\\");
    expect(tex).toContain("4\\phantom{.00} & x");
    expect(tex).not.toContain("{multirow}");
  });
});

it("ED-POB-145: an aligned formula goes out as subequations", () => {
  const rows = "\\begin{align} x &= 1 \\\\ y &= 2 \\end{align}";
  const none: TexCitations = { inText: () => "", entry: () => "", order: (s) => s };
  const out = buildTex({ schemaVersion: 4, sources: [], nodes: [{ type: "formula", id: "f1", tex: rows }] } as unknown as CanonicalDocumentV4, { title: "T", citations: none });
  expect(out).toContain(`\\begin{subequations}\\label{eq:f1}\n${rows}\n\\end{subequations}`);
});
