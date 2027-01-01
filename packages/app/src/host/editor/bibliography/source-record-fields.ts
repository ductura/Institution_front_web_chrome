// The types of a source the account list takes (v5 §2.12) and the fields only some of them have. The lengths are
// those of student.work-source-entries.put.
import type { SourceTypeV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { addedTypeNames } from "./added-type-names.hr.ts";

const capital = (name: string) => name.charAt(0).toLocaleUpperCase("hr") + name.slice(1);

export const sourceKinds = {
  book: "Knjiga", article: "Članak", chapter: "Poglavlje", web: "Mrežni izvor",
  ...(Object.fromEntries(Object.entries(addedTypeNames).map(([type, name]) => [type, capital(name)])) as Record<keyof typeof addedTypeNames, string>),
} satisfies Record<SourceTypeV5, string>;

export type SourceField = { key: string; label: string; max: number; date?: true };

const text = (key: string, label: string, max: number): SourceField => ({ key, label, max });
const publisher = text("publisher", "Izdavač", 300), medium = text("medium", "Medij", 200), version = text("version", "Verzija", 100);

export const typeFields: Partial<Record<SourceTypeV5, readonly SourceField[]>> = {
  thesis: [text("institution", "Ustanova", 300), text("place", "Mjesto", 200)],
  legislation: [text("gazette", "Glasilo", 300), text("gazetteIssue", "Broj glasila", 100)],
  caseLaw: [text("court", "Sud", 300), text("caseNumber", "Broj predmeta (bez imena stranaka)", 100),
    { key: "decisionDate", label: "Datum odluke", max: 10, date: true }],
  archival: [text("archive", "Arhiv", 300), text("collection", "Zbirka", 300), text("signature", "Signatura", 100)],
  standard: [text("standardNumber", "Oznaka norme", 100), publisher],
  patent: [text("patentNumber", "Broj patenta", 100), text("office", "Ured", 300)],
  dataset: [text("repository", "Repozitorij", 300), version],
  software: [publisher, version],
  interview: [{ key: "interviewDate", label: "Datum razgovora", max: 10, date: true }],
  artwork: [medium, text("holder", "Čuva", 300)],
  audiovisual: [medium, publisher, text("duration", "Trajanje", 100)],
};

export const thesisKindField = "thesisKind";
