// ED-CIJELI B24/B42 (prototype app.js `panelUpute`): the lines of the "Upute" group, as pure texts.
import { placesWord } from "../praznine/holes";
import type { Finding } from "../../../../../../src/components/editor/review/checks";

export type UputeSummary = { readonly places: number; readonly warnings: number };

/** The prototype counts findings that stop the submission. Here none does (D-129 is not built): the marks left for later (`required`) are only counted. */
export function uputeSummary(open: readonly Finding[]): UputeSummary {
  const places = open.filter((f) => f.severity === "required").length;
  return { places, warnings: open.length - places };
}

export const uputeHr = {
  task: "Zadatak",
  checks: "Provjere u tekstu",
  findings: (count: number) => count === 0 ? "Lekta više nema otvorenih nalaza." : `Otvoreni nalazi Lekte: ${count}.`,
  requirementsNote: "Zahtjevi fakulteta su u lijevom panelu, pod Zahtjevi rada.",
  places: (n: number) => (n === 0 ? "Nema oznaka za dopunu" : `${n} ${placesWord(n)} za dopunu`),
  neverHolds: "Ne zaustavljaju predaju.",
  nothing: "Nema oznaka za dopunu ni upozorenja.",
  warnings: (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "upozorenje" : "upozorenja"}`,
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
  if (s.places === 0 && s.warnings === 0) return `${uputeHr.requirementsNote} ${uputeHr.nothing}`;
  return `${uputeHr.requirementsNote} ${uputeHr.places(s.places)}, ${uputeHr.warnings(s.warnings)}. ${uputeHr.neverHolds}`;
}
