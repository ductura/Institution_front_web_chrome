import { describe, expect, it } from "vitest";

import { declarationFullText, rulesLinkOf } from "./full-text";
import type { Declared } from "./model";

const declared = (over: Partial<Declared> = {}): Declared => ({
  form: "used", tools: "Ogledni alat", purpose: "Provjera pravopisa", phase: "Dorada",
  humanHelp: { kind: "colleague", text: "Kolegica je pročitala nacrt" }, ...over,
});

describe("rulesLinkOf", () => {
  it("keeps only an absolute https address", () => {
    expect(rulesLinkOf("https://fakultet.invalid/pravilnik.pdf")).toBe("https://fakultet.invalid/pravilnik.pdf");
    for (const bad of ["javascript:alert(1)", "http://fakultet.invalid/p", "/pravilnik", "", "   ", null, undefined]) {
      expect(rulesLinkOf(bad)).toBeNull();
    }
  });
});

describe("declarationFullText", () => {
  it("lists the four fields, the form and the link", () => {
    const text = declarationFullText(declared(), "https://fakultet.invalid/pravilnik");
    expect(text.lines.map((l) => l.value)).toEqual(["Ogledni alat", "Provjera pravopisa", "Dorada", "Kolegica je pročitala nacrt"]);
    expect(text.form).toMatch(/^Koristio sam/);
    expect(text.rulesHref).toBe("https://fakultet.invalid/pravilnik");
  });
  it("says so for empty fields and offers no link without a valid address", () => {
    const text = declarationFullText(declared({ form: "no_use", tools: " ", purpose: "", phase: "", humanHelp: { kind: "none", text: "" } }), "ftp://x");
    expect(text.lines.map((l) => l.value)).toEqual(["nijedan", "nije navedeno", "nije navedeno", "nije navedeno"]);
    expect(text.form).toMatch(/^Nisam koristio/);
    expect(text.rulesHref).toBeNull();
  });
});
