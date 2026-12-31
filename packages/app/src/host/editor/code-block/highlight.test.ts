import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { CODE_LANGUAGES as SCHEMA_LANGUAGES, OFFERED_CODE_LANGUAGES as SCHEMA_OFFERED } from "../../../../../editor-core/src/document/document/schema";
import { CODE_LANGUAGES, OFFERED_CODE_LANGUAGES, isCodeLanguage, languageChoices, highlightRanges, lineCount, rangesFromHtml, loadHighlightEngine, setHighlightEngine } from "./highlight.ts";

afterEach(() => setHighlightEngine(null));

beforeAll(loadHighlightEngine);

describe("highlightRanges", () => {
  it("uses exactly the schema's language list", () => {
    expect([...CODE_LANGUAGES]).toEqual([...SCHEMA_LANGUAGES]);
  });
  it("colours every language of the list, with ranges inside the text and the text unchanged", () => {
    const samples: Record<string, string> = {
      c: "int main(void) { return 0; } // kraj", html: '<p class="a">Tekst</p>', java: "class A { int x = 1; }",
      javascript: "const x = 'a'; function f() { return x; }", python: "def f(x):\n    return 'a' + x  # bilješka",
      r: "x <- c(1, 2, 3)\nmean(x)", sql: "SELECT a FROM t WHERE b = 1;",
      cpp: "#include <vector>\nstd::vector<int> v; // kraj", matlab: "function y = f(x)\n  y = x.^2; % bilješka\nend",
      verilog: "module m(input wire a, output reg b);\nalways @(posedge a) b <= 1'b1;\nendmodule",
      vhdl: "entity e is\n  port (a : in std_logic);\nend entity; -- kraj",
      assembly: "mov eax, 1 ; kraj\nret", bash: "if [ -f a ]; then echo 'b'; fi", csharp: "class A { string b = \"c\"; }",
      go: "package main\nfunc main() {}", julia: "function f(x)\n  return x # kraj\nend", kotlin: "fun main() { val x = 1 }",
      php: "<?php function f($x) { return 'a'; }", rust: "fn main() { let x = 1; }", swift: "func f() -> Int { return 1 }",
      typescript: "interface A { b: number }",
    };
    for (const language of CODE_LANGUAGES) {
      const code = samples[language]!;
      const ranges = highlightRanges(code, language);
      expect(ranges, language).not.toBeNull();
      expect(ranges!.length, language).toBeGreaterThan(0);
      for (const r of ranges!) { expect(r.from).toBeGreaterThanOrEqual(0); expect(r.to).toBeLessThanOrEqual(code.length); expect(r.to).toBeGreaterThan(r.from); }
    }
  });
  it("KOD-JEZICI-WEB: offers C++, MATLAB, Verilog and VHDL with their own grammar", () => {
    expect(CODE_LANGUAGES).toEqual(expect.arrayContaining(["cpp", "matlab", "verilog", "vhdl"]));
    const word = (code: string, language: string, className: string) =>
      (highlightRanges(code, language) ?? []).filter((r) => r.className === className).map((r) => code.slice(r.from, r.to));
    expect(word("std::vector<int> v; constexpr int n = 1;", "cpp", "hljs-keyword")).toContain("constexpr");
    expect(word("function y = f(x)\nend", "matlab", "hljs-keyword")).toContain("function");
    expect(word("module m; endmodule", "verilog", "hljs-keyword")).toContain("module");
    expect(word("entity e is end entity;", "vhdl", "hljs-keyword")).toContain("entity");
    // The list is closed and written exactly: another spelling is not coloured.
    expect(highlightRanges("int x;", "C++")).toBeNull();
    expect(highlightRanges("module m; endmodule", "systemverilog")).toBeNull();
  });
  it("ED-POB-147: new languages are read and coloured but not offered; a block that has one keeps it", () => {
    expect([...OFFERED_CODE_LANGUAGES]).toEqual([...SCHEMA_OFFERED]);
    for (const language of ["assembly", "bash", "csharp", "go", "julia", "kotlin", "php", "rust", "swift", "typescript"] as const) {
      expect(isCodeLanguage(language), language).toBe(true);
      expect(languageChoices(null), language).not.toContain(language);
      expect(languageChoices(language)).toEqual([...OFFERED_CODE_LANGUAGES, language]);
    }
    expect(languageChoices("c")).toEqual(OFFERED_CODE_LANGUAGES);
  });
  it("maps a keyword to the right characters", () => {
    const code = "const x = 1;";
    const keyword = highlightRanges(code, "javascript")!.find((r) => r.className === "hljs-keyword")!;
    expect(code.slice(keyword.from, keyword.to)).toBe("const");
  });
  it("refuses a language outside the list, empty code and no language", () => {
    expect(highlightRanges("echo 1", "cobol")).toBeNull();
    expect(highlightRanges("echo 1", null)).toBeNull();
    expect(highlightRanges("", "javascript")).toBeNull();
  });
  it("gives null, not a throw, when the library is unavailable", () => {
    setHighlightEngine(() => { throw new Error("nedostupno"); });
    expect(highlightRanges("const x = 1;", "javascript")).toBeNull();
  });
  it("gives null when the library's text does not match the code (no wrong ranges)", () => {
    setHighlightEngine(() => "<span class=\"hljs-keyword\">drugo</span>");
    expect(highlightRanges("const", "javascript")).toBeNull();
  });
  it("decodes entities so offsets stay in the source text", () => {
    const code = "a < b && 'c'";
    const ranges = highlightRanges(code, "javascript")!;
    for (const r of ranges) expect(r.to).toBeLessThanOrEqual(code.length);
    expect(rangesFromHtml("a &lt; <span class=\"x\">b</span>", "a < b")).toEqual([{ from: 4, to: 5, className: "x" }]);
  });
  it("skips input over the size limit", () => {
    expect(highlightRanges("a".repeat(20001), "javascript")).toBeNull();
  });
  it("counts lines", () => {
    expect(lineCount("")).toBe(1);
    expect(lineCount("a\nb\n")).toBe(3);
  });
});
