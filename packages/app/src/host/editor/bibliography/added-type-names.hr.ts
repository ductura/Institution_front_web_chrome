// The Croatian names of the source types document v5 adds (v5 §2.12) and of the fields only they have. Typed by
// the schema, so a new type does not build until it has a name here.
import type { SourceType, SourceTypeV5, ThesisKind } from "../../../../../editor-core/src/document/document/schema.ts";

export const addedTypeNames: Readonly<Record<Exclude<SourceTypeV5, SourceType>, string>> = {
  thesis: "ocjenski rad",
  legislation: "propis",
  caseLaw: "sudska odluka",
  archival: "arhivsko gradivo",
  standard: "norma",
  patent: "patent",
  dataset: "skup podataka",
  software: "računalni program",
  interview: "intervju",
  artwork: "umjetničko djelo",
  audiovisual: "audiovizualno djelo",
};

export const thesisKindNames: Readonly<Record<ThesisKind, string>> = {
  undergraduate: "Završni rad",
  graduate: "Diplomski rad",
  specialist: "Specijalistički rad",
  doctoral: "Doktorski rad",
};

/** The names of the fields an added type needs to be complete, beside author, year and title. */
export const addedFieldNames: Readonly<Record<string, string>> = {
  institution: "ustanova",
  gazette: "glasilo",
  court: "sud",
  caseNumber: "broj predmeta",
  decisionDate: "datum odluke",
};
