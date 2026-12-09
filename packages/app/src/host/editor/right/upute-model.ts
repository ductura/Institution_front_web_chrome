// ED-CIJELI B24/B42 (prototype app.js `panelUpute`): the lines of the "Upute" group, as pure texts.
import type { Finding } from "../../../../../../src/components/editor/review/checks";

export type UputeSummary = { readonly blocking: number; readonly warnings: number };

/** Prototype: only the `block` findings stop the submission; here those are the marks left for later (`required`). */
export function uputeSummary(open: readonly Finding[]): UputeSummary {
  const blocking = open.filter((f) => f.severity === "required").length;
  return { blocking, warnings: open.length - blocking };
}

export const uputeHr = {
  task: "Zadatak",
  checks: "Provjere u tekstu",
  requirementsNote: "Zahtjevi fakulteta su u lijevom panelu, pod Zahtjevi rada.",
  blocks: (n: number) => (n === 0 ? "Ništa ne blokira predaju" : n === 1 ? "1 stavka blokira predaju" : `${n} stavki blokira predaju`),
  warnings: (n: number) => (n === 1 ? "1 upozorenje" : `${n} upozorenja`),
  openChecks: "Otvori provjere",
  underline: "Što se podcrtava u tekstu",
  changeHelp: "Promijeni pomoć u tekstu",
  rules: "Pravila",
  rulesNote: "Pravila rada i objašnjenja uz primjere.",
  openRules: "Otvori pravila rada",
  unavailable: "Provjere trenutačno nisu dostupne.",
  checking: "Provjeravam tekst…",
} as const;

export function summaryLine(s: UputeSummary): string {
  return `${uputeHr.requirementsNote} ${uputeHr.blocks(s.blocking)}, ${uputeHr.warnings(s.warnings)}.`;
}
