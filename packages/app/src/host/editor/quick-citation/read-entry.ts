// ED-POB-105: what the quick source reads on the device, before anything is sent: a whole reference (Lekta's parser)
// and the address of a page. DOI, ISBN and titles are the lookup's own.
import type { SourceDraft } from "@ductura/ui";

import type { LocalRead } from "@/components/editor/sources/quick-source/lookup";
import { zagrebLocalMinute } from "@/lib/i18n/zagreb";

import { readEntry } from "./entry";
import type { CitationInput } from "./lekta-faculty-style.mjs";

type Author = SourceDraft["authors"][number];

/** "Horvat, I.; Babić, M." and "Horvat, Ivana, Babić, Marko"; a name without a comma is an organisation. */
function authorsOf(text = ""): Author[] {
  return text.split(";").flatMap((part): Author[] => {
    const names = part.split(",").map((name) => name.trim()).filter((name) => name !== "");
    if (names.length === 0) return [];
    if (names.length % 2 !== 0) return [{ kind: "organization", name: names.join(", ") }];
    return names.flatMap((family, i) => (i % 2 === 0 ? [{ kind: "person" as const, family, given: names[i + 1] ?? "" }] : []));
  });
}

/** A reference and not a title or a sentence with a year in it: "Prezime, I. … 2021" or "Ustanova (2020). Naslov". */
function looksLikeReference(text: string, fields: Partial<CitationInput>): boolean {
  if (!fields.title || !fields.year || !fields.authors) return false;
  return authorsOf(fields.authors).every((a) => a.kind === "person") || /\(\d{4}[a-z]?\)\./u.test(text);
}

/** The parser leaves the pages with the publisher in "Zagreb: Naklada, str. 10-20". */
function publisherOf(fields: Partial<CitationInput>): { publisher: string; pages: string } {
  const [, publisher, pages] = /^(.*?),?\s*(?:str|pp|s)\.\s*(\d+(?:\s*[-–]\s*\d+)?)\.?$/u.exec(fields.publisher ?? "") ?? [];
  return { publisher: publisher ?? fields.publisher ?? "", pages: fields.pages ?? pages ?? "" };
}

export function draftOfReference(type: CitationInput["type"], fields: Partial<CitationInput>): SourceDraft {
  const common = { authors: authorsOf(fields.authors), title: fields.title ?? "", year: Number(fields.year) };
  const { publisher, pages } = publisherOf(fields);
  if (type === "clanak") {
    return { ...common, type: "article", journal: fields.container ?? "", volume: fields.volume ?? "", issue: fields.issue ?? "", pages };
  }
  // The day of access is the student's to say: the reference does not carry it.
  if (type === "mrezni") return { ...common, type: "web", url: fields.url ?? "", accessed: fields.accessed ?? "" };
  const publication = { place: fields.place ?? "", publisher: publisher || (fields.institution ?? "") };
  if (type === "poglavlje") {
    const editors = authorsOf(fields.editor).filter((a) => a.kind === "person");
    return { ...common, ...publication, type: "chapter", editors, bookTitle: fields.container ?? "", pages };
  }
  return { ...common, ...publication, type: "book" };
}

function pageOf(text: string): string | null {
  if (!/^https?:\/\/\S+$/iu.test(text)) return null;
  try { return new URL(text).href; } catch { return null; }
}

/** Reads the entry without a request; null leaves it to the lookup. */
export async function readLocally(input: string, today = new Date()): Promise<LocalRead | null> {
  const entry = readEntry(input);
  if (entry.kind === "identifier") return null;
  const url = pageOf(input.trim());
  if (url) {
    // The day in Zagreb, as every date in the app, not on the device's clock.
    const accessed = zagrebLocalMinute(today.toISOString()).slice(0, 10);
    // No year: the form shows the field empty and asks for it.
    return { kind: "page", draft: { type: "web", authors: [], title: "", year: undefined as unknown as number, url, accessed } };
  }
  if (entry.kind !== "reference" || !/\d{4}/u.test(entry.text)) return null;
  // Lekta's parser comes with the styles of every faculty: loaded only for an entry that can be a reference.
  const { parseReference } = await import("./lekta-faculty-style.mjs");
  const { type, fields, lowConfidence } = parseReference(entry.text);
  return !lowConfidence && looksLikeReference(entry.text, fields) ? { kind: "reference", draft: draftOfReference(type, fields) } : null;
}
